begin;

-- ---------------------------------------------------------------- keşfet arama
-- Artık kullanıcı adı, ad, soyad ve biyografi içinde alt dize araması yapılır.
-- Baştaki @ işareti yok sayılır; büyük/küçük harf duyarsızdır.
create or replace function public.discover_users(
  p_country_codes text[] default null,
  p_online_only boolean default false,
  p_min_price integer default 20,
  p_max_price integer default 70,
  p_search text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  username text,
  first_name text,
  last_name text,
  bio text,
  avatar_url text,
  country_code text,
  price_per_minute smallint,
  created_at timestamptz,
  is_online boolean,
  last_seen_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  term as (
    select nullif(lower(trim(both '@' from btrim(coalesce(p_search, '')))), '') as q
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.bio,
      p.avatar_url,
      p.country_code::text as country_code,
      p.price_per_minute,
      p.created_at,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    cross join viewer v
    cross join term t
    where v.uid is not null
      and p.id <> v.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = v.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = v.uid)
      )
      and (
        p_country_codes is null
        or cardinality(p_country_codes) = 0
        or p.country_code::text = any (p_country_codes)
      )
      and p.price_per_minute >= least(greatest(coalesce(p_min_price, 20), 20), 70)
      and p.price_per_minute <= greatest(least(coalesce(p_max_price, 70), 70), 20)
      and (
        t.q is null
        or p.username_lower like '%' || t.q || '%'
        or lower(coalesce(p.first_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.last_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.bio, '')) like '%' || t.q || '%'
      )
      and (
        not p_online_only
        or coalesce(up.last_seen_at > now() - interval '2 minutes', false)
      )
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.bio,
    c.avatar_url,
    c.country_code,
    c.price_per_minute,
    c.created_at,
    c.is_online,
    c.last_seen_at
  from candidates c
  order by
    c.is_online desc,
    c.raw_last_seen desc nulls last,
    c.created_at desc,
    c.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- --------------------------------------------------- silinen mesaj geri alma
-- Silinen mesajın gövdesi ve ekleri artık 24 saat saklanır; geri alma süresi
-- dolduktan sonra da yalnızca "silindi" olarak görünür.
create or replace function public.delete_message(
  p_message_id uuid,
  p_for_all boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.messages;
begin
  select * into v_row from public.messages where id = p_message_id;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_assert_participant(v_row.conversation_id, v_uid);

  if not p_for_all then
    insert into public.message_deletions (message_id, user_id)
    values (p_message_id, v_uid)
    on conflict do nothing;
    return jsonb_build_object('ok', true, 'for_all', false);
  end if;

  if v_row.sender_id <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.messages
  set deleted_at = now(),
      deleted_for_all = true
  where id = p_message_id;

  update public.conversations
  set last_message_preview = null
  where id = v_row.conversation_id
    and last_message_at = v_row.created_at;

  return jsonb_build_object('ok', true, 'for_all', true);
end;
$$;

-- Toplu silme: kendi mesajlar herkesten, karşı tarafın mesajları yalnızca
-- isteyen kullanıcıdan silinir.
create or replace function public.delete_messages(
  p_message_ids uuid[],
  p_for_all boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.messages;
  v_id uuid;
  v_all integer := 0;
  v_me integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_message_ids is null
     or cardinality(p_message_ids) = 0
     or cardinality(p_message_ids) > 100 then
    raise exception 'invalid_messages' using errcode = '22023';
  end if;

  foreach v_id in array p_message_ids loop
    select * into v_row from public.messages where id = v_id;
    continue when not found;
    perform public.messaging_assert_participant(v_row.conversation_id, v_uid);

    if p_for_all and v_row.sender_id = v_uid then
      if v_row.deleted_for_all then
        continue;
      end if;
      update public.messages
      set deleted_at = now(),
          deleted_for_all = true
      where id = v_id;

      update public.conversations
      set last_message_preview = null
      where id = v_row.conversation_id
        and last_message_at = v_row.created_at;
      v_all := v_all + 1;
    else
      insert into public.message_deletions (message_id, user_id)
      values (v_id, v_uid)
      on conflict do nothing;
      v_me := v_me + 1;
    end if;
  end loop;

  return jsonb_build_object('for_all', v_all, 'for_me', v_me);
end;
$$;

create or replace function public.restore_message(p_message_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.messages;
begin
  select * into v_row from public.messages where id = p_message_id for update;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_assert_participant(v_row.conversation_id, v_uid);

  if v_row.deleted_for_all then
    if v_row.sender_id <> v_uid then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if v_row.deleted_at is null or v_row.deleted_at < now() - interval '24 hours' then
      raise exception 'restore_window_expired' using errcode = '22023';
    end if;

    update public.messages
    set deleted_at = null,
        deleted_for_all = false
    where id = p_message_id;

    update public.conversations
    set last_message_preview = left(coalesce(v_row.body, ''), 140)
    where id = v_row.conversation_id
      and last_message_at = v_row.created_at;
  else
    delete from public.message_deletions
    where message_id = p_message_id
      and user_id = v_uid
      and created_at >= now() - interval '24 hours';
    if not found then
      raise exception 'restore_window_expired' using errcode = '22023';
    end if;
  end if;

  return public.messaging_message_json(p_message_id);
end;
$$;

create or replace function public.restore_messages(p_message_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.messages;
  v_id uuid;
  v_restored integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_message_ids is null
     or cardinality(p_message_ids) = 0
     or cardinality(p_message_ids) > 100 then
    raise exception 'invalid_messages' using errcode = '22023';
  end if;

  foreach v_id in array p_message_ids loop
    select * into v_row from public.messages where id = v_id for update;
    continue when not found;
    perform public.messaging_assert_participant(v_row.conversation_id, v_uid);

    if v_row.deleted_for_all then
      if v_row.sender_id <> v_uid
         or v_row.deleted_at is null
         or v_row.deleted_at < now() - interval '24 hours' then
        continue;
      end if;
      update public.messages
      set deleted_at = null,
          deleted_for_all = false
      where id = v_id;

      update public.conversations
      set last_message_preview = left(coalesce(v_row.body, ''), 140)
      where id = v_row.conversation_id
        and last_message_at = v_row.created_at;
      v_restored := v_restored + 1;
    else
      delete from public.message_deletions
      where message_id = v_id
        and user_id = v_uid
        and created_at >= now() - interval '24 hours';
      if found then
        v_restored := v_restored + 1;
      end if;
    end if;
  end loop;

  return jsonb_build_object('restored', v_restored);
end;
$$;

-- Düzenleme geçmişi: son 24 saatteki düzenlemeler geri alınabilir.
create table if not exists public.message_edit_history (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  editor_id uuid not null references auth.users (id) on delete cascade,
  previous_body text not null,
  replaced_at timestamptz not null default now()
);

create index if not exists message_edit_history_message_idx
  on public.message_edit_history (message_id, replaced_at desc);

alter table public.message_edit_history enable row level security;
revoke all on public.message_edit_history from anon, authenticated;

create or replace function public.edit_message(p_message_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.messages;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  select * into v_row from public.messages where id = p_message_id for update;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_assert_participant(v_row.conversation_id, v_uid);
  if v_row.sender_id <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_row.deleted_at is not null or v_row.kind <> 'text' then
    raise exception 'not_editable' using errcode = '22023';
  end if;
  if v_body is null then
    raise exception 'empty_message' using errcode = '22023';
  end if;

  insert into public.message_edit_history (message_id, editor_id, previous_body)
  values (p_message_id, v_uid, v_row.body);

  update public.messages
  set body = v_body, edited_at = now()
  where id = p_message_id;

  update public.conversations
  set last_message_preview = left(v_body, 140)
  where id = v_row.conversation_id
    and last_message_at = v_row.created_at;

  return public.messaging_message_json(p_message_id);
end;
$$;

create or replace function public.undo_message_edit(p_message_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.messages;
  v_hist public.message_edit_history;
  v_prev timestamp with time zone;
begin
  select * into v_row from public.messages where id = p_message_id for update;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_assert_participant(v_row.conversation_id, v_uid);
  if v_row.sender_id <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_row.deleted_at is not null or v_row.kind <> 'text' then
    raise exception 'not_editable' using errcode = '22023';
  end if;

  select * into v_hist
  from public.message_edit_history
  where message_id = p_message_id
    and replaced_at >= now() - interval '24 hours'
  order by replaced_at desc
  limit 1;

  if not found then
    raise exception 'no_edit_history' using errcode = '22023';
  end if;

  select max(replaced_at) into v_prev
  from public.message_edit_history
  where message_id = p_message_id
    and id <> v_hist.id;

  delete from public.message_edit_history where id = v_hist.id;

  update public.messages
  set body = v_hist.previous_body,
      edited_at = v_prev
  where id = p_message_id;

  update public.conversations
  set last_message_preview = left(v_hist.previous_body, 140)
  where id = v_row.conversation_id
    and last_message_at = v_row.created_at;

  return public.messaging_message_json(p_message_id);
end;
$$;

revoke all on function public.delete_messages(uuid[], boolean) from public;
grant execute on function public.delete_messages(uuid[], boolean) to authenticated;
revoke all on function public.restore_message(uuid) from public;
grant execute on function public.restore_message(uuid) to authenticated;
revoke all on function public.restore_messages(uuid[]) from public;
grant execute on function public.restore_messages(uuid[]) to authenticated;
revoke all on function public.undo_message_edit(uuid) from public;
grant execute on function public.undo_message_edit(uuid) to authenticated;

-- Silinmiş mesajın ekleri/tepkileri istemciye sızmasın; geri alınınca geri gelir.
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
    'attachments', case when m.deleted_for_all then '[]'::jsonb else coalesce((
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
    ), '[]'::jsonb) end,
    'reactions', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'emoji', r.emoji))
      from public.message_reactions r
      where r.message_id = m.id
    ), '[]'::jsonb) end,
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

insert into supabase_migrations.schema_migrations (version, name, statements)
values (
  '20261219120000',
  'message_undo_bulk_search',
  array['select 1']
)
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
