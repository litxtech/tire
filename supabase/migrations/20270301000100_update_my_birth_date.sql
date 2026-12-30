-- Profil düzenlemede doğum tarihi değiştirilebilir.
--
-- profiles_private.birth_date sütununda istemcinin (authenticated) doğrudan
-- UPDATE yetkisi yoktur; 18+ kapısı ve yaş hesapları bu alana dayanır.
-- Değişiklik yalnızca bu RPC üzerinden yapılır; sınırlar kayıt akışındaki
-- complete_onboarding ile aynıdır: en az 18, en fazla 120 yaş.

create or replace function public.update_my_birth_date(p_birth_date date)
returns jsonb
language plpgsql
volatile
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_old date;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_birth_date is null then
    raise exception 'birth_date_required' using errcode = '22023';
  end if;

  if p_birth_date > (current_date - interval '18 years')::date then
    raise exception 'underage' using errcode = '22023';
  end if;

  if p_birth_date < (current_date - interval '120 years')::date then
    raise exception 'invalid_birth_date' using errcode = '22023';
  end if;

  select birth_date into v_old
  from public.profiles_private
  where user_id = v_uid
  for update;

  if not found then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;

  if v_old is distinct from p_birth_date then
    update public.profiles_private
    set birth_date = p_birth_date
    where user_id = v_uid;
  end if;

  return jsonb_build_object('birth_date', p_birth_date);
end;
$$;

revoke all on function public.update_my_birth_date(date) from public, anon;
grant execute on function public.update_my_birth_date(date) to authenticated;
