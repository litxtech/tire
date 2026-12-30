-- Normal sohbette yönetici hesabın karşı tarafın cihazını ve uygulama sürümünü
-- görebilmesi.
--
-- 1) admin_get_chat_client_info(p_conversation_id): sohbetin katılımcılarını
--    user_client_info kayıtlarıyla birlikte döndürür. user_client_info tablosu
--    istemciye kapalıdır; yetki kararı sunucuda `chats.view` izniyle verilir ve
--    fonksiyon yalnızca istenen sohbetin katılımcılarını okur.

begin;

create or replace function public.admin_get_chat_client_info(p_conversation_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_participants jsonb;
begin
  perform public.admin_require('chats.view');

  if p_conversation_id is null or not exists (
    select 1 from public.conversations c where c.id = p_conversation_id
  ) then
    raise exception 'chat_not_found' using errcode = 'P0002';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'user_id', x.user_id,
      'username', x.username,
      'first_name', x.first_name,
      'last_name', x.last_name,
      'left_at', x.left_at,
      'client', case
        when x.platform is null then null
        else jsonb_build_object(
          'platform', x.platform,
          'os_name', x.os_name,
          'os_version', x.os_version,
          'device_model', x.device_model,
          'app_version', x.app_version,
          'browser', x.browser,
          'first_seen_at', x.first_seen_at,
          'last_seen_at', x.last_seen_at,
          'updated_at', x.updated_at
        )
      end
    ) order by x.joined_at
  ), '[]'::jsonb)
  into v_participants
  from (
    select
      cp.user_id,
      cp.joined_at,
      cp.left_at,
      p.username,
      p.first_name,
      p.last_name,
      ci.platform,
      ci.os_name,
      ci.os_version,
      ci.device_model,
      ci.app_version,
      ci.browser,
      ci.first_seen_at,
      ci.last_seen_at,
      ci.updated_at
    from public.conversation_participants cp
    left join public.profiles p on p.id = cp.user_id
    left join public.user_client_info ci on ci.user_id = cp.user_id
    where cp.conversation_id = p_conversation_id
  ) x;

  return jsonb_build_object(
    'conversation_id', p_conversation_id,
    'participants', v_participants
  );
end;
$$;

revoke all on function public.admin_get_chat_client_info(uuid) from public, anon;
grant execute on function public.admin_get_chat_client_info(uuid) to authenticated;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270403000000', 'chat_admin_client_info')
on conflict (version) do nothing;

commit;
