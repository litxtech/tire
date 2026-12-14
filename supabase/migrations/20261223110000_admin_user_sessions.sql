-- Mobil admin: bir kullanıcının tüm oturumlarını sonlandırma.
-- GoTrue admin API'sinde kullanıcı bazlı oturum kapatma ucu yok; refresh token
-- ve session kayıtları burada yetki kontrolü + denetim kaydı ile temizlenir.
create or replace function public.admin_terminate_user_sessions(
  p_user_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_sessions integer := 0;
  v_tokens integer := 0;
begin
  perform public.admin_require('users.manage');
  if p_user_id is null then
    raise exception 'invalid_user_update';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_modify_self';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  if exists (select 1 from public.admin_members where user_id = p_user_id)
     and public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  delete from auth.sessions where user_id = p_user_id;
  get diagnostics v_sessions = row_count;

  delete from auth.refresh_tokens where user_id = p_user_id::text;
  get diagnostics v_tokens = row_count;

  perform public.admin_log(
    'user_sessions_terminated',
    'auth.users',
    p_user_id::text,
    null,
    jsonb_build_object('sessions', v_sessions, 'refresh_tokens', v_tokens),
    v_reason
  );

  return jsonb_build_object(
    'user_id', p_user_id,
    'sessions', v_sessions,
    'refresh_tokens', v_tokens
  );
end;
$$;

revoke all on function public.admin_terminate_user_sessions(uuid, text) from public;
grant execute on function public.admin_terminate_user_sessions(uuid, text) to authenticated;
