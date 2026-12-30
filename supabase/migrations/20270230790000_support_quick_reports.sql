begin;

-- ---------------------------------------------------------------------------
-- Hızlı destek bildirimleri (2026-12-27)
--
-- Mesajlar sekmesi başlığındaki "Destek" düğmesiyle açılan hızlı bildirim
-- ekranı aynı destek talebi altyapısını kullanır: talep `support_tickets`e,
-- ilk mesaj (ve ekleri) `support_ticket_messages`e yazılır; yönetici gelen
-- kutusunda (web + mobil) anında görünür.
--
-- 1) `support_ticket_messages.attachments`: kullanıcının eklediği resim/video
--    bağlantıları (en fazla 4). Biçim, yönetici sohbet balonlarının zaten
--    beklediği {kind,url,file_name,width,height} dizisiyle aynıdır.
-- 2) `create_support_ticket`: isteğe bağlı `p_attachments` parametresiyle
--    genişletilir; ekler sunucuda doğrulanır ve normalize edilir. Eski üç
--    parametreli çağrılar varsayılan değerle aynen çalışmaya devam eder.
-- 3) `get_my_support_ticket` ve `admin_get_support_ticket`: mesajlara
--    `attachments` alanı eklenir. Yönetici okumasındaki mevcut canlı alanlar
--    (is_vip, priority, email) korunur.
-- 4) `admin_delete_support_ticket`: support.manage yetkisiyle talebi ve
--    bağlı mesaj/çeviri/bildirim kayıtlarını siler, denetim kaydı yazar.
-- ---------------------------------------------------------------------------

alter table public.support_ticket_messages
  add column if not exists attachments jsonb not null default '[]'::jsonb;

alter table public.support_ticket_messages
  drop constraint if exists support_ticket_messages_attachments_check;

alter table public.support_ticket_messages
  add constraint support_ticket_messages_attachments_check
  check (
    jsonb_typeof(attachments) = 'array'
    and (case when jsonb_typeof(attachments) = 'array' then jsonb_array_length(attachments) else 0 end) <= 4
  );

-- ---------------------------------------------------------------------------
-- 1) Talep açma (eklerle)
-- ---------------------------------------------------------------------------
drop function if exists public.create_support_ticket(public.support_ticket_category, text, text);

create or replace function public.create_support_ticket(
  p_category public.support_ticket_category,
  p_subject text,
  p_body text,
  p_attachments jsonb default '[]'::jsonb
)
returns public.support_tickets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_subject text := btrim(coalesce(p_subject, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_attachments jsonb := '[]'::jsonb;
  v_item jsonb;
  v_kind text;
  v_url text;
  v_file_name text;
  v_width integer;
  v_height integer;
  v_ticket public.support_tickets;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_category is null then
    raise exception 'invalid_ticket';
  end if;
  if char_length(v_subject) < 3 or char_length(v_subject) > 120 then
    raise exception 'invalid_ticket_subject';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 4000 then
    raise exception 'invalid_ticket_body';
  end if;

  if p_attachments is not null and p_attachments <> 'null'::jsonb then
    if jsonb_typeof(p_attachments) <> 'array' then
      raise exception 'invalid_ticket_attachment';
    end if;
    if jsonb_array_length(p_attachments) > 4 then
      raise exception 'too_many_ticket_attachments';
    end if;

    for v_item in
      select value from jsonb_array_elements(p_attachments)
    loop
      if jsonb_typeof(v_item) <> 'object' then
        raise exception 'invalid_ticket_attachment';
      end if;

      v_kind := lower(btrim(coalesce(v_item ->> 'kind', '')));
      if v_kind not in ('image', 'video') then
        raise exception 'invalid_ticket_attachment';
      end if;

      v_url := btrim(coalesce(v_item ->> 'url', ''));
      if char_length(v_url) < 8 or char_length(v_url) > 600 or v_url !~* '^https://[^\s]+$' then
        raise exception 'invalid_ticket_attachment';
      end if;

      v_file_name := nullif(left(btrim(coalesce(v_item ->> 'file_name', '')), 160), '');

      v_width := case
        when coalesce(v_item ->> 'width', '') ~ '^[0-9]{1,5}$'
          and (v_item ->> 'width')::integer between 1 and 10000
        then (v_item ->> 'width')::integer
        else null
      end;
      v_height := case
        when coalesce(v_item ->> 'height', '') ~ '^[0-9]{1,5}$'
          and (v_item ->> 'height')::integer between 1 and 10000
        then (v_item ->> 'height')::integer
        else null
      end;

      v_attachments := v_attachments || jsonb_build_array(jsonb_build_object(
        'kind', v_kind,
        'url', v_url,
        'file_name', v_file_name,
        'width', v_width,
        'height', v_height
      ));
    end loop;
  end if;

  insert into public.support_tickets (user_id, category, subject)
  values (v_uid, p_category, v_subject)
  returning * into v_ticket;

  insert into public.support_ticket_messages (ticket_id, author_id, author_role, body, attachments)
  values (v_ticket.id, v_uid, 'user', v_body, v_attachments);

  return v_ticket;
end;
$$;

revoke all on function public.create_support_ticket(public.support_ticket_category, text, text, jsonb) from public, anon;
grant execute on function public.create_support_ticket(public.support_ticket_category, text, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Kullanıcının kendi talebi (mesaj ekleriyle)
-- ---------------------------------------------------------------------------
create or replace function public.get_my_support_ticket(p_ticket_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ticket jsonb;
  v_messages jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select to_jsonb(t) into v_ticket
  from (
    select id, category, subject, status, last_message_at, created_at, updated_at, closed_at
    from public.support_tickets
    where id = p_ticket_id and user_id = v_uid
  ) t;

  if v_ticket is null then
    raise exception 'ticket_not_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'author_role', m.author_role,
    'body', m.body,
    'created_at', m.created_at,
    'attachments', coalesce(m.attachments, '[]'::jsonb)
  ) order by m.created_at), '[]'::jsonb)
  into v_messages
  from public.support_ticket_messages m
  where m.ticket_id = p_ticket_id;

  return jsonb_build_object('ticket', v_ticket, 'messages', v_messages);
end;
$$;

revoke all on function public.get_my_support_ticket(uuid) from public, anon;
grant execute on function public.get_my_support_ticket(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Yönetici talep okuması (canlı alanlar korunur, ekler döner)
-- ---------------------------------------------------------------------------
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
    'created_at', m.created_at,
    'attachments', coalesce(m.attachments, '[]'::jsonb)
  ) order by m.created_at), '[]'::jsonb)
  into v_messages
  from public.support_ticket_messages m
  where m.ticket_id = p_ticket_id;

  return jsonb_build_object('ticket', v_ticket, 'messages', v_messages);
end;
$$;

revoke all on function public.admin_get_support_ticket(uuid) from public, anon;
grant execute on function public.admin_get_support_ticket(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Yönetici talebi kaldırır (mesajlar, çeviriler ve bildirimler temizlenir)
-- ---------------------------------------------------------------------------
create or replace function public.admin_delete_support_ticket(
  p_ticket_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ticket public.support_tickets;
  v_message_count integer := 0;
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 300), '');
begin
  perform public.admin_require('support.manage');

  if p_ticket_id is null then
    raise exception 'ticket_not_found';
  end if;

  select * into v_ticket
  from public.support_tickets
  where id = p_ticket_id
  for update;

  if not found then
    raise exception 'ticket_not_found';
  end if;

  select count(*)::integer into v_message_count
  from public.support_ticket_messages
  where ticket_id = p_ticket_id;

  -- Bildirimler talebe işaret eder; silinen talebe tıklanınca boş ekran
  -- açılmaması için kullanıcının bu talebe ait bildirimleri de kaldırılır.
  delete from public.notifications
  where entity_type = 'support_ticket'
    and entity_id = p_ticket_id;

  delete from public.support_tickets where id = p_ticket_id;

  perform public.admin_log(
    'support_ticket_deleted',
    'support_tickets',
    p_ticket_id::text,
    to_jsonb(v_ticket) || jsonb_build_object('message_count', v_message_count),
    null,
    v_reason
  );

  return jsonb_build_object('deleted', true, 'id', p_ticket_id);
end;
$$;

revoke all on function public.admin_delete_support_ticket(uuid, text) from public, anon;
grant execute on function public.admin_delete_support_ticket(uuid, text) to authenticated;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230790000', 'support_quick_reports')
on conflict (version) do nothing;

commit;
