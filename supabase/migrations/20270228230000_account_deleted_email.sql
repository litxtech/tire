-- ---------------------------------------------------------------------------
-- Hesabını silen kullanıcıya otomatik "hesabınız silindi" e-postası
--
-- * user_email_outbox.kind: 'account_deleted' türü eklenir.
-- * Hesap silme iki yoldan da (kullanıcı: delete_my_account, yönetici:
--   admin_erase_account) ortak erase_personal_data fonksiyonundan geçer ve
--   auth.users satırı anonim kabuğa dönmeden önce e-posta adresi burada
--   yakalanır. Ek olarak auth.users üzerindeki BEFORE UPDATE OR DELETE
--   trigger'ı, GoTrue tarafından yapılan silme/yumuşak silmeleri de yakalar.
-- * Kullanıcı başına en fazla bir hesap silindi e-postası kuyruğa alınır.
-- * Abonelikten çıkmış adresler, anonim/geçersiz adresler ve zaten
--   silinmiş kabuklar atlanır. Kuyruk hatası hesap silmeyi asla engellemez.
-- * Gönderim mevcut pg_cron + send-user-email akışıyla otomatik yapılır.
-- ---------------------------------------------------------------------------

begin;

-- 1) Kuyruk türü -------------------------------------------------------------

alter table public.user_email_outbox
  drop constraint if exists user_email_outbox_kind_check;
alter table public.user_email_outbox
  add constraint user_email_outbox_kind_check
  check (kind in ('admin', 'welcome', 'account_deleted'));

create unique index if not exists user_email_outbox_account_deleted_user_idx
  on public.user_email_outbox (user_id)
  where kind = 'account_deleted' and user_id is not null;

-- 2) Kuyruğa ekleme ----------------------------------------------------------

create or replace function public.queue_account_deleted_email(
  p_user_id uuid,
  p_email text,
  p_name text default null
)
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_greeting text;
  v_subject text := 'Your Sigo account has been deleted';
  v_body text;
begin
  if p_user_id is null then
    return false;
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return false;
  end if;
  if v_email like 'deleted+%@deleted.invalid' then
    return false;
  end if;
  if exists (
    select 1 from public.email_unsubscribes s where s.email = v_email
  ) then
    return false;
  end if;

  v_greeting := case
    when v_name is not null then 'Hello ' || v_name || ','
    else 'Hello,'
  end;

  v_body := v_greeting || E'\n\n' ||
'This is to confirm that your Sigo account has been permanently deleted.

Your profile and personal information have been removed, your active sessions have been closed, and your profile is no longer visible to other users on Sigo.

Some records may be kept for a limited period where required for legal, tax, fraud-prevention, or payment obligations. These records are stored with your identity anonymized.

You are welcome to create a new account at any time. If you did not request this deletion, please contact us immediately at support@litxtech.com.

We''re sorry to see you go,
Sigo Management

Sigo is for adults 18+.';

  begin
    insert into public.user_email_outbox (
      user_id, recipient_email, recipient_name,
      subject, body_text, body_html, kind
    )
    values (
      p_user_id, v_email, v_name,
      v_subject, v_body, null, 'account_deleted'
    )
    on conflict do nothing;
  exception
    when others then
      raise warning 'account deleted email queue failed for %: %', p_user_id, sqlerrm;
      return false;
  end;

  return true;
end;
$$;

revoke all on function public.queue_account_deleted_email(uuid, text, text) from public, anon, authenticated;

-- 3) auth.users silme yakalayıcı ---------------------------------------------

create or replace function public.tg_auth_user_account_deleted_email()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(old.email, '')));
  v_name text;
begin
  -- Normal e-posta değişikliği veya zaten anonimleştirilmiş kabuk: atla.
  if old.deleted_at is not null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.deleted_at is null
       and new.email not like 'deleted+%@deleted.invalid' then
      return new;
    end if;
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or v_email like 'deleted+%@deleted.invalid' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  v_name := nullif(btrim(concat_ws(' ',
    coalesce(old.raw_user_meta_data ->> 'first_name', old.raw_user_meta_data ->> 'given_name'),
    old.raw_user_meta_data ->> 'last_name'
  )), '');
  if v_name is null then
    v_name := nullif(btrim(coalesce(
      old.raw_user_meta_data ->> 'full_name',
      old.raw_user_meta_data ->> 'name'
    )), '');
  end if;
  if v_name is null then
    begin
      select nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '')
        into v_name
        from public.profiles p
       where p.id = old.id;
    exception
      when others then
        v_name := null;
    end;
  end if;

  perform public.queue_account_deleted_email(old.id, v_email, v_name);

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.tg_auth_user_account_deleted_email() from public, anon, authenticated;

drop trigger if exists on_auth_user_account_deleted_email on auth.users;
create trigger on_auth_user_account_deleted_email
before update of email, deleted_at or delete on auth.users
for each row execute function public.tg_auth_user_account_deleted_email();

commit;
