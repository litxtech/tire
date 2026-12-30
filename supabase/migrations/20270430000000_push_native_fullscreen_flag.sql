-- Android native tam ekran gelen çağrı bildirimi (yeni yapı) ile eski yapı
-- arasındaki push biçimi farkını sunucunun bilmesi için cihaz yeteneği.
-- Eski yapılar (native_fullscreen_calls = false) bildirim bloğuyla gönderilir
-- ve arka planda sistem ziliyle çalar; yeni yapılar data-only + fullscreen
-- payload alır ve zili SigoFirebaseMessagingService native olarak çalar.
alter table public.push_devices
  add column if not exists native_fullscreen_calls boolean not null default false;

create or replace function public.set_push_device_native_calls(
  p_token text,
  p_enabled boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_token text := btrim(coalesce(p_token, ''));
  v_enabled boolean := coalesce(p_enabled, true);
  v_rows integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if v_token = '' then
    return jsonb_build_object('ok', false, 'updated', 0, 'native_fullscreen_calls', false);
  end if;

  update public.push_devices
     set native_fullscreen_calls = v_enabled,
         last_seen_at = now()
   where user_id = v_uid
     and token = v_token;
  get diagnostics v_rows = row_count;

  return jsonb_build_object(
    'ok', true,
    'updated', v_rows,
    'native_fullscreen_calls', v_enabled
  );
end;
$$;

revoke all on function public.set_push_device_native_calls(text, boolean) from public;
revoke all on function public.set_push_device_native_calls(text, boolean) from anon;
grant execute on function public.set_push_device_native_calls(text, boolean) to authenticated, service_role;
