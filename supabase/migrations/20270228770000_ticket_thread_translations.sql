-- Kullanıcı tarafı destek talebi çevirileri.
--
-- Uygulamanın sohbet çevirisi (message_translations) messages(id) tablosuna FK
-- verdiği ve katılımcı doğrulaması yaptığı için destek talebi balonlarını
-- saklayamıyordu. Bu tablo support_ticket_messages satırları için aynı
-- davranışı taşır: balon, görüntüleyen kullanıcının hesap diline otomatik
-- çevrilir ve çeviri sunucuda kalıcı olur (aynı talep ikinci kez açıldığında
-- yeniden çevrilmez, günlük 300 çeviri kotası boşuna harcanmaz).
--
-- Yönetici tarafının önbelleği ayrıdır (admin_ticket_message_translations,
-- 20270228710000); orası service_role ile yazılır, burası yalnızca talep
-- sahibi kendi RPC'siyle yazar.
begin;

create table if not exists public.user_ticket_message_translations (
  ticket_message_id uuid not null references public.support_ticket_messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  language text not null check (language ~ '^[a-z]{2,3}(-[A-Za-z0-9]+)*$'),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  primary key (ticket_message_id, user_id, language)
);

create index if not exists user_ticket_message_translations_user_idx
  on public.user_ticket_message_translations (user_id, language);

alter table public.user_ticket_message_translations enable row level security;
revoke all on public.user_ticket_message_translations from anon, authenticated;

-- Talebin bilinen çevirileri: {"<message_id>": "<çeviri>"}.
create or replace function public.get_ticket_thread_translations(
  p_ticket_id uuid,
  p_language text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_lang text := lower(btrim(coalesce(p_language, '')));
  v_out jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_lang !~ '^[a-z]{2,3}(-[a-z0-9]+)*$' then
    return '{}'::jsonb;
  end if;
  if not exists (
    select 1 from public.support_tickets st
     where st.id = p_ticket_id and st.user_id = v_uid
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select coalesce(jsonb_object_agg(m.id::text, tr.body), '{}'::jsonb) into v_out
    from public.support_ticket_messages m
    join public.user_ticket_message_translations tr
      on tr.ticket_message_id = m.id
     and tr.user_id = v_uid
     and tr.language = v_lang
   where m.ticket_id = p_ticket_id;

  return coalesce(v_out, '{}'::jsonb);
end;
$$;

revoke all on function public.get_ticket_thread_translations(uuid, text) from public;
grant execute on function public.get_ticket_thread_translations(uuid, text) to authenticated;

-- Tek çeviri yazılır; sahip olunmayan talebin mesajı reddedilir.
create or replace function public.put_ticket_message_translation(
  p_message_id uuid,
  p_language text,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_lang text := lower(btrim(coalesce(p_language, '')));
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_lang !~ '^[a-z]{2,3}(-[a-z0-9]+)*$' then
    raise exception 'invalid_language' using errcode = '22023';
  end if;
  if v_body is null then
    raise exception 'empty_translation' using errcode = '22023';
  end if;
  if char_length(v_body) > 4000 then
    raise exception 'translation_too_long' using errcode = '22003';
  end if;
  if not exists (
    select 1
      from public.support_ticket_messages m
      join public.support_tickets st on st.id = m.ticket_id
     where m.id = p_message_id and st.user_id = v_uid
  ) then
    raise exception 'not_found' using errcode = '02000';
  end if;

  insert into public.user_ticket_message_translations (ticket_message_id, user_id, language, body)
  values (p_message_id, v_uid, v_lang, v_body)
  on conflict (ticket_message_id, user_id, language) do update set body = excluded.body;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.put_ticket_message_translation(uuid, text, text) from public;
grant execute on function public.put_ticket_message_translation(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Migration version row
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228770000', 'ticket_thread_translations')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
