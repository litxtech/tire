-- 20270518000100_reopen_sigo_invite_cash_rewards.sql
-- SIGO INVITE kampanyası USD ödüllerle tekrar açılır:
--   kayıt $0.05, ilk görüntülü görüşme $0.10, 500 coin harcama $0.30,
--   final $0.10 (davetli başına toplam $0.50 -> çekilebilir kazanç bakiyesi).
-- Yalnızca davet arayüzleri açılır (invite.screen, profile.invite);
-- günlük görev / task-earn coin muslukları kapalı kalır.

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

  perform public.admin_update_referral_campaign(
    jsonb_build_object(
      'status', 'active',
      'registration_reward_coins', 0,
      'first_call_reward_coins', 0,
      'spending_reward_coins', 0,
      'final_bonus_coins', 0,
      'registration_reward_minor', 5,
      'first_call_reward_minor', 10,
      'spending_reward_minor', 30,
      'final_bonus_minor', 10,
      'min_call_seconds', 180,
      'min_spend_coins', 500,
      'expiration_days', 30,
      'leaderboard_enabled', true,
      'leaderboard_prize_coins', 0
    ),
    'SIGO INVITE tekrar açıldı: ödüller coin yerine çekilebilir kazanç bakiyesine USD olarak tanımlandı (0.05 + 0.10 + 0.30 + 0.10 = 0.50 USD).'
  );

  perform public.admin_set_feature_control('invite.screen', true);
  perform public.admin_set_feature_control('profile.invite', true);
end $$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270518000100', 'reopen_sigo_invite_cash_rewards')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
