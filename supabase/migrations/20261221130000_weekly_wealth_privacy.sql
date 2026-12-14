-- Haftalık Zenginler: hesap silme gizliliği
-- delete_my_account() profili siler ama auth satırını yalnızca anonimleştirir;
-- bu yüzden push cihazları/kuyruğu/tercihleri ve haftalık üyelik burada
-- açıkça temizlenir. Arşiv değişmez (silinmez) ancak kullanıcının satırı
-- toplam korunarak anonimleştirilir.

begin;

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

  -- Haftalık Zenginler: cihaz/kuyruk/tercih/üyelik kayıtları silinir,
  -- geçmiş hafta arşivindeki satır kimlik bilgileri kaldırılarak korunur
  delete from public.push_queue where user_id = v_uid;
  delete from public.push_devices where user_id = v_uid;
  delete from public.push_preferences where user_id = v_uid;
  delete from public.weekly_wealth_membership where user_id = v_uid;
  update public.weekly_wealth_archives a
     set entries = (
       select jsonb_agg(
                case
                  when e.value ->> 'user_id' = v_uid::text then
                    (e.value - 'user_id' - 'username' - 'avatar_url')
                    || jsonb_build_object(
                         'username', 'Silinmiş kullanıcı',
                         'avatar_url', null)
                  else e.value
                end
                order by e.ordinality)
       from jsonb_array_elements(a.entries) with ordinality as e(value, ordinality)
     )
   where exists (
     select 1
     from jsonb_array_elements(a.entries) as e(value)
     where e.value ->> 'user_id' = v_uid::text
   );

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

commit;
