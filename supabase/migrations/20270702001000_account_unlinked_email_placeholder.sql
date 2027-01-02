-- ============================================================================
-- 20270702001000_account_unlinked_email_placeholder.sql
--
-- Kullanıcı son e-postasını silip hesabında yalnızca sosyal giriş yöntemi
-- bıraktığında auth.users e-postası dahili `unlinked+...@id.sigochat.com`
-- yer tutucusuna taşınır. Bu adresler bağlı e-posta listesine eklenmez,
-- kullanıcıya gösterilmez ve sistem adresi sayılır.
-- ============================================================================

begin;

create or replace function public.sync_auth_user_account_email()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text;
  v_verified timestamptz;
begin
  v_email := lower(btrim(coalesce(new.email, '')));
  if v_email = '' or v_email ~ '^(personal\+[a-z0-9]{16,32}@agency\.sigochat\.com|unlinked\+[a-z0-9]{16,32}@id\.sigochat\.com)$' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_verified := case
      when new.email_confirmed_at is not null then new.email_confirmed_at
      when coalesce(new.raw_app_meta_data->>'provider', 'email') <> 'email'
        then coalesce(new.created_at, now())
      else null
    end;
    insert into public.account_emails (user_id, email, verified_at, created_at)
    values (new.id, v_email, v_verified, coalesce(new.created_at, now()))
    on conflict (email) do update
      set verified_at = coalesce(public.account_emails.verified_at, excluded.verified_at)
      where public.account_emails.user_id = excluded.user_id;
  elsif new.email is distinct from old.email then
    v_verified := case
      when new.email_confirmed_at is not null then new.email_confirmed_at
      when coalesce(new.raw_app_meta_data->>'provider', 'email') <> 'email'
        then coalesce(new.created_at, now())
      else null
    end;
    insert into public.account_emails (user_id, email, verified_at, created_at)
    values (new.id, v_email, v_verified, coalesce(new.created_at, now()))
    on conflict (email) do update
      set verified_at = coalesce(public.account_emails.verified_at, excluded.verified_at)
      where public.account_emails.user_id = excluded.user_id;
  elsif new.email_confirmed_at is not null
    and new.email_confirmed_at is distinct from old.email_confirmed_at then
    update public.account_emails
       set verified_at = coalesce(verified_at, new.email_confirmed_at)
     where user_id = new.id
       and email = v_email;
  end if;

  return new;
end;
$$;

revoke all on function public.sync_auth_user_account_email() from public;

-- Varsa yanlışlıkla eklenmiş yer tutucu adresleri temizle.
delete from public.account_emails
 where email ~ '^unlinked\+[a-z0-9]{16,32}@id\.sigochat\.com$';

notify pgrst, 'reload schema';

commit;
