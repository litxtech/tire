begin;

-- Mesaj JSON'u profile satırı olmayan hesaplarda da dönsün (savunmacı LEFT JOIN)
create or replace function public.messaging_message_json(p_message_id uuid)
returns jsonb
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  select jsonb_build_object(
    'id', m.id,
    'conversation_id', m.conversation_id,
    'sender_id', m.sender_id,
    'client_id', m.client_id,
    'body', case when m.deleted_for_all then null else m.body end,
    'kind', m.kind,
    'reply_to_id', m.reply_to_id,
    'edited_at', m.edited_at,
    'deleted_at', m.deleted_at,
    'deleted_for_all', m.deleted_for_all,
    'created_at', m.created_at,
    'sender', jsonb_build_object(
      'id', m.sender_id,
      'username', coalesce(p.username, 'deleted-user'),
      'first_name', p.first_name,
      'last_name', p.last_name,
      'avatar_url', p.avatar_url,
      'country_code', p.country_code
    ),
    'attachments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'kind', a.kind,
        'url', a.url,
        'file_name', a.file_name,
        'content_type', a.content_type,
        'size_bytes', a.size_bytes,
        'duration_ms', a.duration_ms,
        'width', a.width,
        'height', a.height,
        'metadata', a.metadata
      ) order by a.created_at)
      from public.message_attachments a
      where a.message_id = m.id
    ), '[]'::jsonb),
    'reactions', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'emoji', r.emoji))
      from public.message_reactions r
      where r.message_id = m.id
    ), '[]'::jsonb),
    'receipts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', rc.user_id,
        'delivered_at', rc.delivered_at,
        'read_at', rc.read_at
      ))
      from public.message_receipts rc
      where rc.message_id = m.id
    ), '[]'::jsonb),
    'translations', coalesce((
      select jsonb_object_agg(t.language, t.body)
      from public.message_translations t
      where t.message_id = m.id
        and t.user_id = (select auth.uid())
    ), '{}'::jsonb)
  )
  from public.messages m
  left join public.profiles p on p.id = m.sender_id
  where m.id = p_message_id;
$function$;

revoke all on function public.messaging_message_json(uuid) from public;
grant execute on function public.messaging_message_json(uuid) to authenticated;

-- Discover ülke çipleri için aktif kullanıcı sayıları
create or replace function public.get_country_user_counts()
returns table(country_code text, user_count integer)
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  select p.country_code::text as country_code, count(*)::integer as user_count
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where p.country_code is not null
    and p.discoverable
    and pp.status = 'active'
  group by p.country_code
  order by count(*) desc, p.country_code;
$function$;

revoke all on function public.get_country_user_counts() from public;
grant execute on function public.get_country_user_counts() to anon, authenticated;

-- Oturum listesi (yalnızca çağıranın kendi oturumları)
create or replace function public.list_my_sessions()
returns table(
  id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  refreshed_at timestamptz,
  not_after timestamptz,
  user_agent text,
  ip inet,
  tag text
)
language sql
stable security definer
set search_path to 'auth', 'public', 'pg_temp'
as $function$
  select
    s.id,
    s.created_at,
    s.updated_at,
    coalesce(s.refreshed_at, s.updated_at) as refreshed_at,
    coalesce(s.not_after, 'infinity'::timestamptz) as not_after,
    s.user_agent,
    s.ip,
    s.tag
  from auth.sessions s
  where s.user_id = auth.uid()
    and coalesce(s.not_after, 'infinity'::timestamptz) > now()
  order by coalesce(s.refreshed_at, s.updated_at) desc;
$function$;

revoke all on function public.list_my_sessions() from public;
grant execute on function public.list_my_sessions() to authenticated;

-- Tek oturumu sonlandırma
create or replace function public.revoke_my_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path to 'auth', 'public', 'pg_temp'
as $function$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from auth.sessions s
  where s.id = p_session_id
    and s.user_id = auth.uid();
end;
$function$;

revoke all on function public.revoke_my_session(uuid) from public;
grant execute on function public.revoke_my_session(uuid) to authenticated;

-- Oturum koruması: yalnızca askıya alınmış / kapatılmış / yasaklı hesaplar çıkışa zorlanır
create or replace function public.my_account_state()
returns table(status text, role text, banned boolean, has_profile boolean)
language sql
stable security definer
set search_path to 'public', 'auth', 'pg_temp'
as $function$
  select
    coalesce(pp.status::text, 'unknown') as status,
    coalesce(pp.role::text, 'user') as role,
    (u.banned_until is not null and u.banned_until > now()) as banned,
    pp.user_id is not null as has_profile
  from auth.users u
  left join public.profiles_private pp on pp.user_id = u.id
  where u.id = auth.uid();
$function$;

revoke all on function public.my_account_state() from public;
grant execute on function public.my_account_state() to authenticated;

-- Hesabımı sil: kişisel/sosyal veriyi temizler, mali kayıtları yasal saklama için tutar,
-- auth hesabını anonimleştirip kalıcı yasaklar (sert silme FK/immutable kısıtları nedeniyle imkansız).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path to 'public', 'auth', 'storage', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_status text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select pp.role::text, pp.status::text
    into v_role, v_status
  from public.profiles_private pp
  where pp.user_id = v_uid;

  if v_role = 'admin' then
    raise exception 'account_protected' using errcode = '42501';
  end if;

  if v_status = 'closed' then
    return;
  end if;

  -- Mesajlaşma
  delete from public.message_receipts where user_id = v_uid;
  delete from public.message_reactions where user_id = v_uid;
  delete from public.message_deletions where user_id = v_uid;
  delete from public.message_translations where user_id = v_uid;
  delete from public.messages where sender_id = v_uid;
  delete from public.conversation_participants where user_id = v_uid;
  delete from public.conversations c
  where not exists (
    select 1 from public.conversation_participants cp where cp.conversation_id = c.id
  );

  -- Sosyal / kişisel veriler
  delete from public.blocks where blocker_id = v_uid or blocked_id = v_uid;
  delete from public.reports where reporter_id = v_uid or reported_user_id = v_uid;
  delete from public.profile_views where viewer_id = v_uid or viewed_id = v_uid;
  delete from public.invites where inviter_id = v_uid or invitee_id = v_uid;
  delete from public.invite_codes where user_id = v_uid;
  delete from public.user_presence where user_id = v_uid;
  delete from public.user_devices where user_id = v_uid;
  delete from public.user_activity_days where user_id = v_uid;
  delete from public.translation_usage where user_id = v_uid;
  delete from public.task_notifications where user_id = v_uid;
  delete from public.finance_notifications where user_id = v_uid;
  delete from public.support_ticket_messages where author_id = v_uid;
  delete from public.support_tickets where user_id = v_uid;
  delete from public.kyc_documents where user_id = v_uid;
  delete from public.kyc_verifications where user_id = v_uid;
  delete from public.age_verifications where user_id = v_uid;
  delete from public.admin_members where user_id = v_uid;

  -- Ödeme yöntemi, geçmiş işlemlerle RESTRICT bağlı olabileceği için anonimleştirilir
  update public.payout_methods
     set active = false,
         is_default = false,
         account_holder = 'Deleted user',
         bank_name = null,
         iban = null,
         account_number = null,
         bank_address = null,
         updated_at = now()
   where user_id = v_uid;

  -- Açık çağrılar kapatılır; mali çağrı kayıtları saklanır
  update public.calls
     set status = 'cancelled',
         ended_at = coalesce(ended_at, now())
   where status in ('ringing', 'accepted')
     and (caller_id = v_uid or callee_id = v_uid);

  -- Profil kayıtları
  delete from public.profiles_private where user_id = v_uid;
  delete from public.profiles where id = v_uid;

  -- Auth oturumları ve ikinci faktorler
  delete from auth.sessions where user_id = v_uid;
  delete from auth.mfa_factors where user_id = v_uid;
  delete from auth.one_time_tokens where user_id = v_uid;

  -- Kimlikleri anonimleştir (e-posta alanı identity_data'dan üretilir)
  update auth.identities
     set provider_id = v_uid::text,
         identity_data = jsonb_build_object('sub', v_uid::text),
         updated_at = now()
   where user_id = v_uid;

  -- Auth hesabını anonimleştir + kalıcı yasakla
  update auth.users
     set email = 'deleted+' || replace(v_uid::text, '-', '') || '@deleted.invalid',
         phone = null,
         raw_user_meta_data = '{}'::jsonb,
         confirmation_token = '',
         recovery_token = '',
         email_change = '',
         email_change_token_new = '',
         email_change_token_current = '',
         reauthentication_token = '',
         phone_change = '',
         phone_change_token = '',
         banned_until = now() + interval '100 years',
         updated_at = now()
   where id = v_uid;
end;
$function$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;

notify pgrst, 'reload schema';

commit;
