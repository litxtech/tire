-- ---------------------------------------------------------------------------
-- Resmî hesaptan karşılama mesajı.
--
-- Akış:
--   1. Kullanıcı onboarding'i tamamlar (e-posta kaydında handle_new_user
--      zaten `onboarding_completed = true` ile satır açar; sosyal kayıtta
--      complete_onboarding bu alanı true yapar).
--   2. profiles_private tetikleyicisi `send_official_welcome` çağırır.
--   3. Şablon kullanıcının hesap dilinde seçilir (yoksa İngilizce, sonra
--      Türkçe). Mesaj `sigo` profilinden normal bir sohbet mesajı olarak
--      yazılır; sohbet listesi, önizleme ve çeviri akışı değişmeden çalışır.
--   4. Bildirim tercihi açıksa bildirim merkezine 'system' satırı eklenir.
--      Sohbet mesajı itmesini mevcut `notifications_on_message` tetikleyicisi
--      ayrıca kuyruklar.
--
-- Tekillik: `official_message_log` üzerindeki kısmi tekil indeks sayesinde
-- aynı kullanıcıya ikinci karşılama yazılmaz. Dil sonradan değişirse sohbet
-- ekranındaki mevcut otomatik çeviri, mesajı yeni dile çevirir.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- Resmî hesabın UUID'si (istemciye açılmaz).
-- ---------------------------------------------------------------------------
create or replace function public.official_account_user(p_kind text default 'sigo')
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select user_id
  from public.official_accounts
  where kind = coalesce(nullif(btrim(p_kind), ''), 'sigo');
$$;

revoke all on function public.official_account_user(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Ortak gönderim: sohbeti açar, iki tarafı katılımcı yapar, mesajı ve
-- makbuzları yazar, sohbet önizlemesini günceller ve denetim kaydını tutar.
--
-- Yalnızca sunucu içinden çağrılır. Engel, pasif hesap ve geçersiz gövde
-- çağrıdan önce doğrulanır; burada da savunma amaçlı tekrar kontrol edilir.
-- ---------------------------------------------------------------------------
create or replace function public.official_deliver(
  p_target uuid,
  p_kind text,
  p_body text,
  p_template text default null,
  p_sent_by uuid default null
)
returns table (delivered_message_id uuid, delivered_conversation_id uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_official uuid := public.official_account_user('sigo');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_pair_key text;
  v_conv uuid;
  v_msg uuid;
  v_log uuid;
begin
  if p_target is null
     or p_kind is null
     or p_kind not in ('welcome', 'manual')
     or v_official is null
     or p_target = v_official then
    return;
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    return;
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = p_target and b.blocked_id = v_official)
       or (b.blocker_id = v_official and b.blocked_id = p_target)
  ) then
    return;
  end if;

  if p_kind = 'welcome' then
    insert into public.official_message_log (target_user_id, kind, template)
    values (p_target, 'welcome', coalesce(nullif(btrim(p_template), ''), 'welcome'))
    on conflict (target_user_id, template) where kind = 'welcome' do nothing
    returning id into v_log;

    if v_log is null then
      return;
    end if;
  else
    insert into public.official_message_log (
      target_user_id, kind, template, sent_by
    )
    values (p_target, p_kind, p_template, p_sent_by)
    returning id into v_log;
  end if;

  v_pair_key := least(p_target::text, v_official::text)
                || ':'
                || greatest(p_target::text, v_official::text);

  insert into public.conversations (pair_key, created_by)
  values (v_pair_key, v_official)
  on conflict (pair_key) do update
    set updated_at = now()
  returning id into v_conv;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conv, v_official),
         (v_conv, p_target)
  on conflict do nothing;

  insert into public.messages (
    conversation_id, sender_id, client_id, body, kind, created_at
  )
  values (
    v_conv, v_official, gen_random_uuid(), v_body, 'text', now()
  )
  returning id into v_msg;

  insert into public.message_receipts (message_id, user_id)
  values (v_msg, v_official),
         (v_msg, p_target)
  on conflict do nothing;

  update public.message_receipts
     set delivered_at = coalesce(delivered_at, now()),
         read_at = coalesce(read_at, now())
   where message_id = v_msg
     and user_id = v_official;

  update public.conversations
     set last_message_at = (
           select created_at from public.messages where id = v_msg
         ),
         last_message_preview = left(v_body, 140),
         last_message_kind = 'text'
   where id = v_conv;

  update public.official_message_log
     set message_id = v_msg
   where id = v_log;

  return query select v_msg, v_conv;
end;
$$;

revoke all on function public.official_deliver(uuid, text, text, text, uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Karşılama gönderimi.
--
-- Kullanıcının hesap dili `profiles_private.language` alanıdır. Dil yeni
-- kayıtta geçerli 17 koddan biri olduğundan şablon neredeyse her zaman
-- bulunur; yine de şablon silinmişse İngilizce, sonra Türkçe denenir.
-- ---------------------------------------------------------------------------
create or replace function public.send_official_welcome(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_official uuid := public.official_account_user('sigo');
  v_lang text;
  v_status public.account_status;
  v_first_name text;
  v_title text;
  v_body text;
  v_delivered record;
begin
  if p_user_id is null or v_official is null or p_user_id = v_official then
    return null;
  end if;

  select p.first_name, pp.language, pp.status
    into v_first_name, v_lang, v_status
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
   where p.id = p_user_id;

  if not found or v_status <> 'active' then
    return null;
  end if;

  select t.title, t.body
    into v_title, v_body
    from public.official_welcome_templates t
   where t.locale = coalesce(v_lang, 'en');

  if v_body is null then
    select t.title, t.body
      into v_title, v_body
      from public.official_welcome_templates t
     where t.locale = 'en';
  end if;

  if v_body is null then
    select t.title, t.body
      into v_title, v_body
      from public.official_welcome_templates t
     where t.locale = 'tr';
  end if;

  if v_body is null then
    return null;
  end if;

  -- Şablonlar `{name}` yer tutucusu kullanabilir; ad yoksa boş bırakılır.
  v_body := replace(v_body, '{name}', coalesce(v_first_name, ''));
  v_title := replace(v_title, '{name}', coalesce(v_first_name, ''));

  select *
    into v_delivered
    from public.official_deliver(
      p_user_id, 'welcome', v_body, 'welcome', null
    );

  if v_delivered.delivered_message_id is null then
    return null;
  end if;

  -- Bildirim merkezi satırı: sohbeti doğrudan açar ve hazır metni taşır.
  -- Kullanıcı sistem duyurularını kapattıysa yalnızca sohbet mesajı kalır.
  if public.notifications_enabled(p_user_id, 'system') then
    insert into public.notifications (
      user_id, kind, entity_type, entity_id, data
    )
    values (
      p_user_id,
      'system',
      'official_welcome',
      v_official,
      jsonb_build_object(
        'source', 'official_welcome',
        'title', v_title,
        'body', left(v_body, 180),
        'deep_link', '/chat/' || v_delivered.delivered_conversation_id::text,
        'conversation_id', v_delivered.delivered_conversation_id::text,
        'message_id', v_delivered.delivered_message_id::text
      )
    );
  end if;

  return v_delivered.delivered_message_id;
end;
$$;

revoke all on function public.send_official_welcome(uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Onboarding tetikleyicisi.
--
-- Kayıt akışını asla durdurmaz: gönderim hatası yutulur ve yalnızca uyarı
-- bırakır. E-posta kaydında satır zaten `onboarding_completed = true` ile
-- açılır (INSERT); sosyal kayıtta complete_onboarding güncellemesi (UPDATE)
-- tetikler. Kendi hesabına karşılama yazılmaz.
-- ---------------------------------------------------------------------------
create or replace function public.official_welcome_on_onboarding()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(new.onboarding_completed, false) then
    begin
      perform public.send_official_welcome(new.user_id);
    exception when others then
      raise warning 'official welcome failed for %: %', new.user_id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

revoke all on function public.official_welcome_on_onboarding() from public;

drop trigger if exists profiles_private_official_welcome on public.profiles_private;
create trigger profiles_private_official_welcome
after insert or update of onboarding_completed on public.profiles_private
for each row execute function public.official_welcome_on_onboarding();

commit;
