-- Arayanın çağrı ekranında kullandığı cihaz bilgisi.
--
-- Aranan kişi, gelen/etkin çağrı ekranında arayanın cihazını görür. Bilgi
-- istemciden serbest metin olarak alınmaz; arayanın giriş/oturum sırasında
-- `record_user_client_info` ile sunucuya bildirdiği `user_client_info`
-- satırından okunur. Fonksiyon yalnızca çağrının taraflarına, yalnızca
-- çalan veya süren çağrı için yanıt verir; tablo istemciye doğrudan açılmaz.

begin;

create or replace function public.get_call_caller_device(p_call_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_call public.calls;
  v_client public.user_client_info;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_call_id is null then
    raise exception 'invalid_call';
  end if;

  select * into v_call
  from public.calls
  where id = p_call_id;

  if not found then
    raise exception 'invalid_call';
  end if;
  if v_call.caller_id <> v_uid and v_call.callee_id <> v_uid then
    raise exception 'forbidden';
  end if;
  if v_call.status not in ('ringing', 'accepted') then
    return null;
  end if;

  select * into v_client
  from public.user_client_info
  where user_id = v_call.caller_id;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'platform', v_client.platform,
    'device_model', v_client.device_model,
    'os_name', v_client.os_name,
    'os_version', v_client.os_version,
    'browser', v_client.browser
  );
end;
$$;

revoke all on function public.get_call_caller_device(uuid) from public, anon;
grant execute on function public.get_call_caller_device(uuid) to authenticated;

commit;
