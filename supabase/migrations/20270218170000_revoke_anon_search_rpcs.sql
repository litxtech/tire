-- 20270218150000'te arama RPC'leri yeniden olusturulurken Supabase'in anon
-- rolune verdigi dogrudan EXECUTE izinleri kaldirilmamisti; bu uc RPC
-- yalnizca oturumlu kullanicilar ve service_role tarafindan cagrilabilir.

begin;

revoke all on function public.nearby_users(integer, integer)
  from public, anon;
grant execute on function public.nearby_users(integer, integer)
  to authenticated, service_role;

revoke all on function public.message_contacts(text, boolean, boolean, integer, integer)
  from public, anon;
grant execute on function public.message_contacts(text, boolean, boolean, integer, integer)
  to authenticated, service_role;

revoke all on function public.agency_invite_candidates(uuid, text, integer)
  from public, anon;
grant execute on function public.agency_invite_candidates(uuid, text, integer)
  to authenticated, service_role;

commit;
