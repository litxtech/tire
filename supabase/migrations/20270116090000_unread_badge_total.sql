-- Uygulama ikonu rozeti, Bildirimler merkezindeki okunmamışları sayıyordu.
-- Sohbet mesajları merkeze yazılmadığı için (20270102120000) mesaj geldiğinde
-- rozet hiç artmıyordu ve FCM'e gönderilen notification_count 0 kalıyordu.
--
-- Bu fonksiyon tek bir toplam döndürür: okunmamış bildirimler + okunmamış
-- sohbet mesajları. Worker push gönderirken (badge/notification_count) ve
-- uygulama ön plandayken ikon rozetini eşitlerken aynı sayıyı kullanır.

begin;

create or replace function public.unread_badge_total(p_user_id uuid default null)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller uuid := (select auth.uid());
  v_uid uuid := coalesce(p_user_id, (select auth.uid()));
  v_notifications integer;
  v_messages integer;
begin
  if v_uid is null then
    return 0;
  end if;
  -- Oturum sahibi yalnızca kendi sayısını okuyabilir; servis rolü her kullanıcıyı.
  if v_caller is not null and v_caller <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select count(*)::int into v_notifications
  from public.notifications n
  where n.user_id = v_uid
    and n.read_at is null;

  select count(*)::int into v_messages
  from public.conversation_participants cp
  join public.messages m
    on m.conversation_id = cp.conversation_id
  where cp.user_id = v_uid
    and m.sender_id <> v_uid
    and m.deleted_at is null
    and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
    and m.created_at > coalesce(cp.deleted_at, 'epoch'::timestamptz)
    and not exists (
      select 1
      from public.message_deletions md
      where md.message_id = m.id and md.user_id = v_uid
    );

  return coalesce(v_notifications, 0) + coalesce(v_messages, 0);
end;
$$;

revoke all on function public.unread_badge_total(uuid) from public, anon;
grant execute on function public.unread_badge_total(uuid) to authenticated, service_role;

commit;
