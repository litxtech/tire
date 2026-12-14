-- Liderlik ödülü henüz dağıtılmadığı için yanıltıcı ödül havuzu
-- vaadi kapatılır. Gerçek bir haftalık/aylık ödeme işi eklendiğinde bu
-- kısıt kaldırılmalıdır.
begin;

alter table public.referral_campaigns
  add constraint referral_leaderboard_prize_disabled
  check (leaderboard_prize_coins = 0);

insert into supabase_migrations.schema_migrations (version, name)
values ('20270118110100', 'sigo_invite_leaderboard_guard')
on conflict (version) do nothing;

commit;
