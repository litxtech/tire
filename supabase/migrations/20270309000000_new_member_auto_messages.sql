-- ---------------------------------------------------------------------------
-- Yeni üyelere otomatik mesaj dağıtımı.
--
-- Kullanıcı "Oto mesaj"ını doldurduğunda (metin ve/veya fotoğraf) bu mesaj
-- artık yalnızca arkadaşlık kabulünde değil, yeni kayıt olan üyelerin
-- onboarding'i tamamlandığı anda da gönderilir. Her yeni üyeye en fazla
-- 5 farklı kullanıcının otomatik mesajı gider; gönderenler etkin hesap
-- olmalı ve arada engel bulunmamalıdır. Yeni üyenin kendisi gönderen olamaz.
--
-- Tekillik: `auto_message_new_member_log (new_user_id, sender_id)` çifti
-- birincil anahtardır; aynı gönderen aynı yeni üyeye ikinci kez yazılmaz.
-- Üye başına toplam gönderim 5 ile sınırlıdır (tetikleyici birden fazla
-- çalışsa bile kalan hak kadar yeni gönderen seçilir).
--
-- Mesajlar normal `messages` satırlarıdır: sohbet listesi, okundu bilgisi,
-- çeviri ve bildirim akışları değişmeden çalışır (aynı biçim:
-- arkadaşlık kabulündeki `friendship_auto_greet`).
-- ---------------------------------------------------------------------------

begin;

create table if not exists public.auto_message_new_member_log (
  new_user_id uuid not null references auth.users (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid,
  message_id uuid,
  created_at timestamptz not null default now(),
  primary key (new_user_id, sender_id)
);

comment on table public.auto_message_new_member_log is
  'Yeni üyeye hangi kullanıcının otomatik mesajının gönderildiğini tutar; aynı çift ikinci kez yazılmaz.';

alter table public.auto_message_new_member_log enable row level security;

-- Tabloya doğrudan erişim yoktur; yalnızca sunucu içinden yazılır.
revoke all on public.auto_message_new_member_log from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Yeni üyeye otomatik mesajları yazar.
--
-- Yalnızca sunucu içinden (onboarding tetikleyicisi) çağrılır. Gönderilen
-- mesaj sayısını döner. Hata fırlatırsa çağıran tetikleyici yutar; kayıt
-- akışı etkilenmez.
-- ---------------------------------------------------------------------------
create or replace function public.deliver_new_member_auto_messages(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_fanout constant integer := 5;
  v_existing integer := 0;
  v_remaining integer;
  v_new record;
  v_auto record;
  v_pair_key text;
  v_conversation_id uuid;
  v_message_id uuid;
  v_log_id uuid;
  v_body text;
  v_kind text;
  v_offset integer := 0;
  v_sent integer := 0;
begin
  if p_user_id is null then
    return 0;
  end if;

  select p.id as user_id,
         pp.status,
         coalesce(pp.onboarding_completed, false) as onboarded
    into v_new
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
   where p.id = p_user_id;

  if not found or v_new.status <> 'active' or not v_new.onboarded then
    return 0;
  end if;

  -- Üye başına ömür boyu gönderim hakkı: daha önce gönderilenler düşülür.
  select count(*)
    into v_existing
    from public.auto_message_new_member_log l
   where l.new_user_id = p_user_id;

  v_remaining := greatest(0, v_fanout - v_existing);
  if v_remaining <= 0 then
    return 0;
  end if;

  for v_auto in
    select m.user_id, m.body, m.image_url, m.image_width, m.image_height
      from public.friend_auto_messages m
      join public.profiles_private pp
        on pp.user_id = m.user_id
       and pp.status = 'active'
       and coalesce(pp.onboarding_completed, false)
     where m.enabled
       and m.user_id <> p_user_id
       and (
         nullif(btrim(coalesce(m.body, '')), '') is not null
         or m.image_url is not null
       )
       and not exists (
         select 1
           from public.auto_message_new_member_log l
          where l.new_user_id = p_user_id
            and l.sender_id = m.user_id
       )
       and not exists (
         select 1
           from public.blocks b
          where (b.blocker_id = p_user_id and b.blocked_id = m.user_id)
             or (b.blocker_id = m.user_id and b.blocked_id = p_user_id)
       )
     order by random()
     limit v_remaining
  loop
    insert into public.auto_message_new_member_log (new_user_id, sender_id)
    values (p_user_id, v_auto.user_id)
    on conflict (new_user_id, sender_id) do nothing
    returning new_user_id into v_log_id;

    if v_log_id is null then
      continue;
    end if;

    v_pair_key := least(p_user_id::text, v_auto.user_id::text)
                  || ':'
                  || greatest(p_user_id::text, v_auto.user_id::text);

    insert into public.conversations (pair_key, created_by)
    values (v_pair_key, v_auto.user_id)
    on conflict (pair_key) do update
      set updated_at = now()
    returning id into v_conversation_id;

    insert into public.conversation_participants (conversation_id, user_id)
    values (v_conversation_id, v_auto.user_id),
           (v_conversation_id, p_user_id)
    on conflict do nothing;

    v_body := nullif(btrim(coalesce(v_auto.body, '')), '');
    v_kind := case when v_auto.image_url is not null then 'image' else 'text' end;
    -- Aynı işlemde yazılan mesajların sırası sohbet akışında korunsun diye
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
    values (v_message_id, p_user_id),
           (v_message_id, v_auto.user_id)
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

    update public.auto_message_new_member_log
       set conversation_id = v_conversation_id,
           message_id = v_message_id
     where new_user_id = p_user_id
       and sender_id = v_auto.user_id;

    v_sent := v_sent + 1;
  end loop;

  return v_sent;
end;
$function$;

revoke all on function public.deliver_new_member_auto_messages(uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Onboarding tetikleyicisi.
--
-- Resmî karşılama tetikleyicisiyle aynı noktada çalışır: e-posta kaydında
-- INSERT, sosyal kayıtta onboarding_completed güncellemesi. Kayıt akışını
-- asla durdurmaz; gönderim hatası yutulur ve yalnızca uyarı bırakır.
-- ---------------------------------------------------------------------------
create or replace function public.new_member_auto_messages_on_onboarding()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if coalesce(new.onboarding_completed, false) then
    begin
      perform public.deliver_new_member_auto_messages(new.user_id);
    exception when others then
      raise warning 'new member auto messages failed for %: %', new.user_id, sqlerrm;
    end;
  end if;
  return new;
end;
$function$;

revoke all on function public.new_member_auto_messages_on_onboarding() from public;

drop trigger if exists profiles_private_new_member_auto_messages on public.profiles_private;
create trigger profiles_private_new_member_auto_messages
after insert or update of onboarding_completed on public.profiles_private
for each row execute function public.new_member_auto_messages_on_onboarding();

insert into supabase_migrations.schema_migrations (version, name, statements)
values (
  '20270309000000',
  'new_member_auto_messages',
  array['select 1']
)
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
