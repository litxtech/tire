-- Kapakta yanında duran karakteri kaldırma.
--
-- Profil kapağında sahibin yanında, kabul edilmiş ilişkisi olan kişinin kendi
-- karakteri durur (sevgili/dost/arkadaş; bkz. uygulamada coverPair.ts). O ana
-- kadar bu ikinci karakteri kaldırmanın tek yolu ilişkiyi sonlandırmaktı
-- (friend_remove). Artık ilişki türü ve dostluk korunarak yalnızca kapaktaki
-- yan karakter gizlenebilir; dilediği zaman geri açabilir.
--
--   * profiles.cover_companion_hidden (varsayılan false) yalnızca sahibi
--     set_cover_companion_hidden RPC'siyle yazar (rich_badge_hidden ile aynı
--     desen; kolon UPDATE yetkisi authenticated'a verilmez, SECURITY DEFINER
--     RPC üzerinden yazılır).
--   * Bayrak her profilde okunur (herkese açık profil satırına dahil edilir);
--     kapak çifti bayrak açıkken çizilmez, ziyaretçiler de yan karakteri
--     görmez. İlişki listeleri, sohbet ve bildirimler etkilenmez.

begin;

alter table public.profiles
  add column if not exists cover_companion_hidden boolean not null default false;

comment on column public.profiles.cover_companion_hidden is
  'Profil kapaginda sahibin yaninda duran iliski karakteri gizli mi; yalnizca set_cover_companion_hidden RPC yazar.';

grant select (cover_companion_hidden) on public.profiles to authenticated;

create or replace function public.set_cover_companion_hidden(p_hidden boolean)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_hidden boolean := coalesce(p_hidden, false);
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update public.profiles
     set cover_companion_hidden = v_hidden
   where id = v_uid;
  if not found then
    raise exception 'user_not_found';
  end if;
  return v_hidden;
end;
$function$;

revoke all on function public.set_cover_companion_hidden(boolean) from public;
revoke all on function public.set_cover_companion_hidden(boolean) from anon;
grant execute on function public.set_cover_companion_hidden(boolean) to authenticated, service_role;

commit;
