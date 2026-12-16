begin;

-- ---------------------------------------------------------------------------
-- admin_live_ban ACL sıkılaştırması.
--
-- Supabase'in public şemasındaki varsayılan fonksiyon yetkileri yeni
-- fonksiyonlara anon EXECUTE da verir; yalnızca PUBLIC'ten revoke etmek
-- anon'un açık kalmasına yol açar. Bu iki yönetici RPC'si yalnızca giriş
-- yapmış yöneticiler (authenticated + users.manage) tarafından çağrılabilir.
-- ---------------------------------------------------------------------------

revoke all on function public.admin_ban_user(uuid, integer, text) from public, anon;
grant execute on function public.admin_ban_user(uuid, integer, text) to authenticated;

revoke all on function public.admin_set_user_status(uuid, public.account_status, text) from public, anon;
grant execute on function public.admin_set_user_status(uuid, public.account_status, text) to authenticated;

commit;
