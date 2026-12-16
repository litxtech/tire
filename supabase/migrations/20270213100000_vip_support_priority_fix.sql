begin;

-- ---------------------------------------------------------------------------
-- VIP destek önceliği: sıralama sayfalamadan ÖNCE uygulanır.
--
-- Önceki tanımda iç sorgu yalnızca son mesaja göre sıralayıp limit/offset
-- uyguluyor, dış sorgu ise elde kalan sayfayı önceliğe göre diziyordu. Bu
-- yüzden VIP talebi ilk sayfada görünmüyor, sayfa taşımıyordu. Artık öncelik
-- ifadesi hem iç hem dış sıralamada ilk anahtar; eşitlikte son mesaj, oluşma
-- zamanı ve talep kimliğiyle kararlı sıralama yapılır.
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_support_tickets(
  p_status text default null,
  p_search text default null,
  p_assigned_to_me boolean default false,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('support.view');

  select count(*)
  into v_total
  from public.support_tickets s
  join public.profiles pr on pr.id = s.user_id
  where (nullif(p_status, '') is null or s.status = p_status::public.support_ticket_status)
    and (not coalesce(p_assigned_to_me, false) or s.assigned_to = (select auth.uid()))
    and (v_search is null
         or s.id::text ilike '%' || v_search || '%'
         or s.subject ilike '%' || v_search || '%'
         or pr.username ilike '%' || v_search || '%');

  select coalesce(jsonb_agg(to_jsonb(t) order by t.priority desc, t.last_message_at desc, t.created_at desc, t.id), '[]'::jsonb)
  into v_rows
  from (
    select
      s.id, s.user_id, pr.username, s.category, s.subject, s.status,
      s.assigned_to, ap.username as assigned_username,
      s.last_message_at, s.created_at, s.updated_at, s.closed_at,
      public.vip_active_for(s.user_id) as is_vip,
      (s.status not in ('resolved', 'closed') and public.vip_entitled(s.user_id, 'vip_support_priority')) as priority,
      (select count(*) from public.support_ticket_messages m where m.ticket_id = s.id) as message_count
    from public.support_tickets s
    join public.profiles pr on pr.id = s.user_id
    left join public.profiles ap on ap.id = s.assigned_to
    where (nullif(p_status, '') is null or s.status = p_status::public.support_ticket_status)
      and (not coalesce(p_assigned_to_me, false) or s.assigned_to = (select auth.uid()))
      and (v_search is null
           or s.id::text ilike '%' || v_search || '%'
           or s.subject ilike '%' || v_search || '%'
           or pr.username ilike '%' || v_search || '%')
    order by
      (s.status not in ('resolved', 'closed') and public.vip_entitled(s.user_id, 'vip_support_priority')) desc,
      s.last_message_at desc,
      s.created_at desc,
      s.id
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_support_tickets(text, text, boolean, integer, integer) from public;
grant execute on function public.admin_list_support_tickets(text, text, boolean, integer, integer) to authenticated;

create or replace function public.admin_get_support_ticket(p_ticket_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_ticket jsonb;
  v_messages jsonb;
begin
  perform public.admin_require('support.view');

  select to_jsonb(t) into v_ticket
  from (
    select
      s.*, pr.username, pr.country_code,
      ap.username as assigned_username,
      public.vip_active_for(s.user_id) as is_vip,
      (s.status not in ('resolved', 'closed') and public.vip_entitled(s.user_id, 'vip_support_priority')) as priority,
      case when public.admin_has_permission('users.email.view')
        then (select u.email from auth.users u where u.id = s.user_id) else null end as email
    from public.support_tickets s
    join public.profiles pr on pr.id = s.user_id
    left join public.profiles ap on ap.id = s.assigned_to
    where s.id = p_ticket_id
  ) t;

  if v_ticket is null then
    raise exception 'ticket_not_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'author_id', m.author_id,
    'author_role', m.author_role,
    'author_username', (select p.username from public.profiles p where p.id = m.author_id),
    'body', m.body,
    'created_at', m.created_at
  ) order by m.created_at), '[]'::jsonb)
  into v_messages
  from public.support_ticket_messages m
  where m.ticket_id = p_ticket_id;

  return jsonb_build_object('ticket', v_ticket, 'messages', v_messages);
end;
$$;

revoke all on function public.admin_get_support_ticket(uuid) from public;
grant execute on function public.admin_get_support_ticket(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
