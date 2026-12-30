-- 20270427000000_disable_tasks_and_invite_rewards.sql
-- Günlük görev ve davet (referral) ödüllerinin geçici olarak kapatılması.
--
-- İstek (2026-12-29): "günlük görev davet sistemi vs kapat". Ücretsiz coin
-- muslukları (görev ödülleri, davet ödülleri) istismar edildiği için hem
-- arayüz hem sunucu tarafında kapatılır.
--
-- 1) Özellik bayrakları (feature_controls) false yapılır:
--    - tasks.screen   : Görev ekranı kapanır; ayrıca coin_ledger üzerindeki
--                       guard_task_reward_credit tetikleyicisi entry_type =
--                       'task_reward' kayıtlarını 'tasks_disabled' hatasıyla
--                       reddeder (sunucu taraflı sert blok: claim_task_reward,
--                       task_earn_credit/claim_task_earn dahil).
--    - tasks.legacy / tasks.earn / tasks.invite : görev ekranı içi sekmeler
--                       ve task/[id] detay ekranı (FeatureGuard → /).
--    - profile.tasks  : profildeki görev kartı/kısayolu gizlenir.
--    - profile.invite : profildeki davet kartı ve davet butonu gizlenir.
--    - invite.screen  : davet ekranı kapanır (FeatureGuard → /).
-- 2) Davet kampanyası 'ended' durumuna alınır ve dört ödül tutarı
--    (registration / first_call / spending / final) 0'a çekilir:
--    - apply_referral_code artık 'referral_campaign_inactive' verir; yeni
--      davet kodu uygulanamaz, /invite/[code] iniş ekranı "geçersiz" gösterir.
--    - get_referral_public_config {campaign: null, valid: false} döner.
--    - referral_refresh_invite mevcut bekleyen davetleri işlemeye devam etse
--      bile referral_award tutar <= 0 iken null döner: hiçbir yeni davet
--      ödülü yazılmaz. referral_steps satırları admin_update_referral_campaign
--      tarafından 0'a eşitlenir; admin_referral_audit kaydı düşer.
--
-- Admin panelden tekrar açmak için: özellik bayraklarını aç (tasks.screen,
-- tasks.legacy, tasks.earn, tasks.invite, profile.tasks, profile.invite,
-- invite.screen) ve admin_update_referral_campaign ile kampanyayı
-- status='active' + ödül tutarlarını geri yazarak aç.
--
-- Not: mevcut coin bakiyelerine ve geçmiş defter kayıtlarına dokunulmaz;
-- yalnızca bundan sonraki ödül üretimi durur.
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

  perform public.admin_set_feature_control('tasks.screen', false);
  perform public.admin_set_feature_control('tasks.legacy', false);
  perform public.admin_set_feature_control('tasks.earn', false);
  perform public.admin_set_feature_control('tasks.invite', false);
  perform public.admin_set_feature_control('profile.tasks', false);
  perform public.admin_set_feature_control('profile.invite', false);
  perform public.admin_set_feature_control('invite.screen', false);

  perform public.admin_update_referral_campaign(
    jsonb_build_object(
      'status', 'ended',
      'registration_reward_coins', 0,
      'first_call_reward_coins', 0,
      'spending_reward_coins', 0,
      'final_bonus_coins', 0
    ),
    'Görev ve davet ödülleri geçici olarak kapatıldı (davet/tek kullanımlık e-posta istismarı).'
  );
end $$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270427000000', 'disable_tasks_and_invite_rewards')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
