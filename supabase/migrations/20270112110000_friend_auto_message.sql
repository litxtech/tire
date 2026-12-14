-- ---------------------------------------------------------------------------
-- Arkadaş olunca otomatik karşılama mesajı.
--
-- Kullanıcı ayarlarından bir metin ve/veya fotoğraf hazırlar. Arkadaşlık
-- isteği kabul edildiği anda, iki tarafın da etkin otomatik mesajı aynı
-- sohbet dizisine sunucu tarafında yazılır. Böylece gönderen çevrimdışı olsa
-- bile mesaj kaybolmaz; iki taraf da sonradan sohbette görür.
--
-- Otomatik mesajlar normal `messages` satırlarıdır: sohbet listesi, okundu
-- bilgisi, çeviri ve bildirim akışları değişmeden çalışır.
-- ---------------------------------------------------------------------------

begin;

create table if not exists public.friend_auto_messages (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  body text check (
    body is null or char_length(btrim(body)) between 1 and 500
  ),
  image_url text check (
    image_url is null
    or (char_length(image_url) between 8 and 2048 and image_url ~ '^https://')
  ),
  image_width integer check (
    image_width is null or image_width between 1 and 10000
  ),
  image_height integer check (
    image_height is null or image_height between 1 and 10000
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.friend_auto_messages is
  'Arkadaşlık kabul edildiğinde karşı tarafa gönderilecek kişisel otomatik mesaj.';

alter table public.friend_auto_messages enable row level security;

-- Tabloya doğrudan erişim yoktur; yalnızca aşağıdaki RPC'ler kullanılır.
revoke all on public.friend_auto_messages from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Kendi otomatik mesajını okuma.
-- ---------------------------------------------------------------------------
create or replace function public.get_auto_message()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_result jsonb;
begin
  select jsonb_build_object(
           'enabled', coalesce(m.enabled, false),
           'body', m.body,
           'image_url', m.image_url,
           'image_width', m.image_width,
           'image_height', m.image_height
         )
    into v_result
    from (select v_uid as user_id) u
    left join public.friend_auto_messages m on m.user_id = u.user_id;

  return v_result;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Kendi otomatik mesajını kaydetme.
--
-- Fotoğraf, sohbet medyasıyla aynı yükleme klasörüne (`chat/<uid>/...`) konur;
-- URL'nin gerçekten bu kullanıcının klasörüne ait olduğu doğrulanır.
-- ---------------------------------------------------------------------------
create or replace function public.set_auto_message(
  p_enabled boolean,
  p_body text,
  p_image_url text,
  p_image_width integer,
  p_image_height integer
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_image text := nullif(btrim(coalesce(p_image_url, '')), '');
  v_width integer;
  v_height integer;
  v_enabled boolean;
  v_result jsonb;
begin
  if v_body is not null and char_length(v_body) > 500 then
    raise exception 'message_too_long';
  end if;

  if v_image is not null then
    if char_length(v_image) > 2048
       or v_image !~ (
         '^https://(tire\.litxtech\.com|[a-z0-9-]+\.workers\.dev)/media/chat/'
         || v_uid::text
         || '/[^[:space:]]+$'
       ) then
      raise exception 'invalid_image';
    end if;

    if p_image_width is not null
       and (p_image_width < 1 or p_image_width > 10000) then
      raise exception 'invalid_image_dimensions';
    end if;
    if p_image_height is not null
       and (p_image_height < 1 or p_image_height > 10000) then
      raise exception 'invalid_image_dimensions';
    end if;

    v_width := p_image_width;
    v_height := p_image_height;
  end if;

  -- Metin ve fotoğraf yoksa ayar etkin kalamaz.
  v_enabled := coalesce(p_enabled, false)
               and (v_body is not null or v_image is not null);

  insert into public.friend_auto_messages (
    user_id, enabled, body, image_url, image_width, image_height
  )
  values (v_uid, v_enabled, v_body, v_image, v_width, v_height)
  on conflict (user_id) do update
    set enabled = excluded.enabled,
        body = excluded.body,
        image_url = excluded.image_url,
        image_width = excluded.image_width,
        image_height = excluded.image_height,
        updated_at = now();

  select jsonb_build_object(
           'enabled', m.enabled,
           'body', m.body,
           'image_url', m.image_url,
           'image_width', m.image_width,
           'image_height', m.image_height
         )
    into v_result
    from public.friend_auto_messages m
   where m.user_id = v_uid;

  return v_result;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Arkadaşlık kabulünde iki tarafın otomatik mesajlarını yazar.
--
-- Yalnızca sunucu içinden çağrılır. Tek bir sohbet dizisi oluşturur, iki
-- tarafı katılımcı yapar ve sırasıyla istek sahibinin, sonra isteği kabul
-- edenin mesajını ekler. Kabul edenin mesajı en son yazıldığı için sohbet
-- listesi önizlemesi onun mesajını gösterir.
-- ---------------------------------------------------------------------------
create or replace function public.friendship_auto_greet(
  p_user_a uuid,
  p_user_b uuid
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_pair_key text;
  v_conversation_id uuid;
  v_auto record;
  v_message_id uuid;
  v_body text;
  v_kind text;
  v_offset integer := 0;
begin
  if p_user_a is null or p_user_b is null or p_user_a = p_user_b then
    return;
  end if;

  -- Etkin hesabı olmayan kullanıcı adına mesaj yazılmaz.
  if not exists (
    select 1
      from public.friend_auto_messages m
      join public.profiles_private pp
        on pp.user_id = m.user_id
       and pp.status = 'active'
     where m.user_id in (p_user_a, p_user_b)
       and m.enabled
       and (
         nullif(btrim(coalesce(m.body, '')), '') is not null
         or m.image_url is not null
       )
  ) then
    return;
  end if;

  v_pair_key := least(p_user_a::text, p_user_b::text)
                || ':'
                || greatest(p_user_a::text, p_user_b::text);

  insert into public.conversations (pair_key, created_by)
  values (v_pair_key, p_user_a)
  on conflict (pair_key) do update
    set updated_at = now()
  returning id into v_conversation_id;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conversation_id, p_user_a),
         (v_conversation_id, p_user_b)
  on conflict do nothing;

  for v_auto in
    select m.*
      from public.friend_auto_messages m
      join public.profiles_private pp
        on pp.user_id = m.user_id
       and pp.status = 'active'
     where m.user_id in (p_user_a, p_user_b)
       and m.enabled
       and (
         nullif(btrim(coalesce(m.body, '')), '') is not null
         or m.image_url is not null
       )
     order by (m.user_id = p_user_a) desc
  loop
    v_body := nullif(btrim(coalesce(v_auto.body, '')), '');
    v_kind := case when v_auto.image_url is not null then 'image' else 'text' end;
    -- Aynı işlemde yazılan iki mesajın sırası sohbet akışında korunsun diye
    -- `now()` sabitine küçük, artan bir gecikme eklenir.
    v_offset := v_offset + 1;

    insert into public.messages (
      conversation_id, sender_id, client_id, body, kind, created_at
    )
    values (
      v_conversation_id,
      v_auto.user_id,
      gen_random_uuid(),
      v_body,
      v_kind,
      now() + (v_offset - 1) * interval '1 millisecond'
    )
    returning id into v_message_id;

    if v_auto.image_url is not null then
      insert into public.message_attachments (
        message_id, kind, url, content_type, width, height
      )
      values (
        v_message_id,
        'image',
        v_auto.image_url,
        null,
        v_auto.image_width,
        v_auto.image_height
      );
    end if;

    insert into public.message_receipts (message_id, user_id)
    values (v_message_id, p_user_a),
           (v_message_id, p_user_b)
    on conflict do nothing;

    update public.message_receipts
       set delivered_at = coalesce(delivered_at, now()),
           read_at = coalesce(read_at, now())
     where message_id = v_message_id
       and user_id = v_auto.user_id;

    update public.conversations
       set last_message_at = (
             select created_at from public.messages where id = v_message_id
           ),
           last_message_preview = left(
             coalesce(v_body, '[' || v_kind || ']'),
             140
           ),
           last_message_kind = v_kind
     where id = v_conversation_id;
  end loop;
end;
$function$;

revoke all on function public.get_auto_message() from public;
revoke all on function public.set_auto_message(boolean, text, text, integer, integer) from public;
revoke all on function public.friendship_auto_greet(uuid, uuid) from public;

grant execute on function public.get_auto_message() to authenticated, service_role;
grant execute on function public.set_auto_message(boolean, text, text, integer, integer)
  to authenticated, service_role;

-- Karşılama yardımcısı yalnızca sunucu içinden (friend_respond) çağrılır.
revoke all on function public.friendship_auto_greet(uuid, uuid)
  from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Arkadaşlık kabulü tamamlandıktan sonra otomatik mesajları gönderir.
-- Mesaj gönderimi başarısız olsa bile arkadaşlık kabulü geri alınmaz.
-- ---------------------------------------------------------------------------
create or replace function public.friend_respond(p_request_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_row public.friendships;
begin
  select * into v_row from public.friendships
  where id = p_request_id and addressee_id = v_uid and status = 'pending';
  if not found then
    raise exception 'request_not_found';
  end if;
  if public.feed_blocked(v_uid, v_row.requester_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  update public.friendships
     set status = case
           when coalesce(p_accept, false) then 'accepted'::public.friendship_status
           else 'declined'::public.friendship_status
         end,
         responded_at = now(),
         updated_at = now()
   where id = p_request_id;

  if coalesce(p_accept, false) then
    begin
      perform public.friendship_auto_greet(v_row.requester_id, v_uid);
    exception when others then
      -- Karşılama mesajı gönderilemese bile arkadaşlık kabulü tamamlanır.
      raise warning 'friendship_auto_greet failed: %', sqlerrm;
    end;
  end if;

  return jsonb_build_object(
    'state', case when coalesce(p_accept, false) then 'friends' else 'none' end,
    'request_id', p_request_id
  );
end;
$function$;

insert into supabase_migrations.schema_migrations (version, name, statements)
values (
  '20270112110000',
  'friend_auto_message',
  array['select 1']
)
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
