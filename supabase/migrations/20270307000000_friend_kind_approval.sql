-- Dostlar: kabul edilmiş ilişkide tür değişikliği ("Dost olarak ekle" /
-- "Sevgili olarak ekle") artık karşı tarafın onayına gider.
--
-- Öncesinde friend_set_kind, kabul edilmiş ilişkinin türünü tek taraflı ve
-- sessizce değiştiriyordu; karşı tarafa ne istek ne bildirim gidiyordu.
-- Şimdi:
--   * friend_set_kind yeni türü friendships.pending_kind alanına yazar, karşı
--     tarafa uygulama içi bildirim + push gönderir ve bekleyen isteği döndürür.
--   * friend_respond_kind isteği yanıtlar (onay: tür uygulanır, istek sahibine
--     "kabul edildi" bildirimi gider; ret: istek temizlenir, tür değişmez).
--   * friend_cancel_kind isteği geri çeker.
--   * friend_state bekleyen tür isteğini (pending_kind / pending_direction)
--     bildirir; eski istemciler bu alanları yok sayar.
--   * Bekleyen/mevcut arkadaşlık isteklerinin bildirim verisi relation_kind
--     taşır; kabul push'u ilişki türüne göre yazılır (sevgili/dostluk/arkadaşlık).
--   * friend_send_request_kind push bağlantısı doğrudan İstekler sekmesini açar.

-- ---------------------------------------------------------------------------
-- 1) friendships: bekleyen ilişki türü isteği kolonları
-- ---------------------------------------------------------------------------

alter table public.friendships
  add column if not exists pending_kind text,
  add column if not exists pending_kind_by uuid,
  add column if not exists pending_kind_at timestamptz;

alter table public.friendships
  drop constraint if exists friendships_pending_kind_check;

alter table public.friendships
  add constraint friendships_pending_kind_check
  check (pending_kind is null or pending_kind in ('friend', 'dost', 'partner'));

alter table public.friendships
  drop constraint if exists friendships_pending_kind_by_fkey;

alter table public.friendships
  add constraint friendships_pending_kind_by_fkey
  foreign key (pending_kind_by) references auth.users (id) on delete set null;

-- ---------------------------------------------------------------------------
-- 2) friend_state: bekleyen tür isteğini de döndürür (canlı tanıma göre)
-- ---------------------------------------------------------------------------

create or replace function public.friend_state(p_other_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_row public.friendships;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_other_id is null then
    raise exception 'invalid_user';
  end if;
  if p_other_id = v_uid then
    return jsonb_build_object('state', 'self');
  end if;
  -- Yasaklı / kapatılmış / silinmiş hesapla ilişki durumu gösterilmez.
  if public.account_is_hidden(p_other_id) then
    return jsonb_build_object('state', 'none');
  end if;
  if public.feed_blocked(v_uid, p_other_id) then
    return jsonb_build_object('state', 'blocked');
  end if;
  select * into v_row from public.friendships
  where status in ('pending', 'accepted')
    and (
      (requester_id = v_uid and addressee_id = p_other_id)
      or (requester_id = p_other_id and addressee_id = v_uid)
    )
  limit 1;
  if not found then
    return jsonb_build_object('state', 'none');
  end if;
  if v_row.status = 'accepted' then
    return jsonb_build_object(
      'state', 'friends',
      'request_id', v_row.id,
      'kind', v_row.relation_kind,
      'pending_kind', v_row.pending_kind,
      'pending_direction', case
        when v_row.pending_kind is null then null
        when v_row.pending_kind_by = v_uid then 'outgoing'
        else 'incoming'
      end
    );
  end if;
  if v_row.requester_id = v_uid then
    return jsonb_build_object('state', 'outgoing', 'request_id', v_row.id, 'kind', v_row.relation_kind);
  end if;
  return jsonb_build_object('state', 'incoming', 'request_id', v_row.id, 'kind', v_row.relation_kind);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 3) friend_respond_kind: bekleyen ilişki türü isteğini yanıtlar
-- ---------------------------------------------------------------------------

create or replace function public.friend_respond_kind(p_other_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_row public.friendships;
  v_kind text;
begin
  if p_other_id is null or p_other_id = v_uid then
    raise exception 'invalid_user';
  end if;
  if public.feed_blocked(v_uid, p_other_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;
  select * into v_row from public.friendships
  where status = 'accepted'
    and pending_kind is not null
    and pending_kind_by = p_other_id
    and (
      (requester_id = v_uid and addressee_id = p_other_id)
      or (requester_id = p_other_id and addressee_id = v_uid)
    )
  limit 1;
  if not found then
    raise exception 'request_not_allowed';
  end if;
  v_kind := v_row.pending_kind;

  if coalesce(p_accept, false) then
    update public.friendships
       set relation_kind = v_kind,
           pending_kind = null,
           pending_kind_by = null,
           pending_kind_at = null,
           updated_at = now()
     where id = v_row.id;
    delete from public.notifications
     where kind = 'friend_request'
       and entity_type = 'friendship'
       and entity_id = v_row.id
       and data ->> 'mode' = 'kind';
    if public.notifications_enabled(p_other_id, 'friend_accept') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, data
      )
      values (
        p_other_id, 'friend_accept', v_uid, 'profile', v_uid,
        jsonb_build_object('user_id', v_uid, 'relation_kind', v_kind)
      );
    end if;
  else
    update public.friendships
       set pending_kind = null,
           pending_kind_by = null,
           pending_kind_at = null,
           updated_at = now()
     where id = v_row.id;
    delete from public.notifications
     where kind = 'friend_request'
       and entity_type = 'friendship'
       and entity_id = v_row.id
       and data ->> 'mode' = 'kind';
  end if;

  return public.friend_state(p_other_id);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 4) friend_cancel_kind: istek sahibi bekleyen tür isteğini geri çeker
-- ---------------------------------------------------------------------------

create or replace function public.friend_cancel_kind(p_other_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_id uuid;
begin
  if p_other_id is null or p_other_id = v_uid then
    raise exception 'invalid_user';
  end if;
  update public.friendships
     set pending_kind = null,
         pending_kind_by = null,
         pending_kind_at = null,
         updated_at = now()
   where status = 'accepted'
     and pending_kind is not null
     and pending_kind_by = v_uid
     and (
       (requester_id = v_uid and addressee_id = p_other_id)
       or (requester_id = p_other_id and addressee_id = v_uid)
     )
  returning id into v_id;
  if v_id is null then
    raise exception 'request_not_allowed';
  end if;
  delete from public.notifications
   where kind = 'friend_request'
     and entity_type = 'friendship'
     and entity_id = v_id
     and data ->> 'mode' = 'kind';
  return public.friend_state(p_other_id);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5) friend_set_kind: tür değişikliği artık karşı tarafın onayına gider
-- ---------------------------------------------------------------------------

create or replace function public.friend_set_kind(p_other_id uuid, p_kind text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_kind text := btrim(coalesce(p_kind, ''));
  v_row public.friendships;
  v_username text;
  v_lang text;
  v_pending_at timestamptz;
begin
  if p_other_id is null or p_other_id = v_uid then
    raise exception 'invalid_user';
  end if;
  if v_kind not in ('friend', 'dost', 'partner') then
    raise exception 'invalid_kind';
  end if;
  if public.feed_blocked(v_uid, p_other_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;
  select * into v_row from public.friendships
  where status = 'accepted'
    and (
      (requester_id = v_uid and addressee_id = p_other_id)
      or (requester_id = p_other_id and addressee_id = v_uid)
    )
  limit 1;
  if not found then
    raise exception 'friendship_not_found';
  end if;

  -- Mevcut tür seçildi: kendi bekleyen değişiklik isteğini iptal eder.
  if v_row.relation_kind = v_kind then
    if v_row.pending_kind is not null and v_row.pending_kind_by = v_uid then
      update public.friendships
         set pending_kind = null,
             pending_kind_by = null,
             pending_kind_at = null,
             updated_at = now()
       where id = v_row.id;
      delete from public.notifications
       where kind = 'friend_request'
         and entity_type = 'friendship'
         and entity_id = v_row.id
         and data ->> 'mode' = 'kind';
    end if;
    return public.friend_state(p_other_id);
  end if;

  -- Karşı tarafın aynı tür isteği bekliyorsa bu seçim onay sayılır.
  if v_row.pending_kind = v_kind and v_row.pending_kind_by = p_other_id then
    return public.friend_respond_kind(p_other_id, true);
  end if;

  v_pending_at := now();
  update public.friendships
     set pending_kind = v_kind,
         pending_kind_by = v_uid,
         pending_kind_at = v_pending_at,
         updated_at = v_pending_at
   where id = v_row.id;

  -- Aynı ilişki için eski bekleyen tür isteği bildirimi kalmasın.
  delete from public.notifications
   where kind = 'friend_request'
     and entity_type = 'friendship'
     and entity_id = v_row.id
     and data ->> 'mode' = 'kind';

  if public.notifications_enabled(p_other_id, 'friend_request') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      p_other_id, 'friend_request', v_uid, 'friendship', v_row.id,
      jsonb_build_object(
        'request_id', v_row.id,
        'user_id', v_uid,
        'relation_kind', v_kind,
        'mode', 'kind'
      )
    );
  end if;

  select username into v_username from public.profiles where id = v_uid;
  v_username := coalesce(nullif(v_username, ''), 'Sigo');
  select language into v_lang from public.profiles_private where user_id = p_other_id;

  if coalesce((select friend_requests from public.push_preferences where user_id = p_other_id), true)
     and exists (
       select 1 from public.push_devices
       where user_id = p_other_id and not disabled
     ) then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_other_id,
      'friend_request',
      'friend_kind:' || gen_random_uuid()::text,
      jsonb_build_object(
        'title', case
          when v_lang = 'tr' then
            case v_kind
              when 'dost' then 'Dostluk isteği'
              when 'partner' then 'Sevgili isteği'
              else 'Arkadaşlık isteği'
            end
          else
            case v_kind
              when 'dost' then 'Close friend request'
              when 'partner' then 'Partner request'
              else 'Friend request'
            end
        end,
        'body', case
          when v_lang = 'tr' then '@' || v_username || case v_kind
            when 'dost' then ' seninle dost olmak istiyor.'
            when 'partner' then ' seninle sevgili olmak istiyor.'
            else ' seninle arkadaş olmak istiyor.'
          end
          else '@' || v_username || case v_kind
            when 'dost' then ' wants to be your close friend.'
            when 'partner' then ' wants to be your partner.'
            else ' wants to be friends with you.'
          end
        end,
        'data', jsonb_build_object(
          'deep_link', '/u/' || v_username,
          'type', 'friend_request',
          'request_id', v_row.id::text,
          'user_id', v_uid::text,
          'relation_kind', v_kind,
          'mode', 'kind'
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return public.friend_state(p_other_id);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 6) friend_remove: kaldırılan ilişkide bekleyen tür isteği temizlenir
-- ---------------------------------------------------------------------------

create or replace function public.friend_remove(p_target_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_id uuid;
begin
  update public.friendships
     set status = 'removed',
         responded_at = now(),
         updated_at = now(),
         pending_kind = null,
         pending_kind_by = null,
         pending_kind_at = null
   where status = 'accepted'
     and (
       (requester_id = v_uid and addressee_id = p_target_id)
       or (requester_id = p_target_id and addressee_id = v_uid)
     )
  returning id into v_id;
  if v_id is null then
    raise exception 'friendship_not_found';
  end if;
  delete from public.notifications
   where kind = 'friend_request'
     and entity_type = 'friendship'
     and entity_id = v_id
     and data ->> 'mode' = 'kind';
  return jsonb_build_object('state', 'none');
end;
$function$;

-- ---------------------------------------------------------------------------
-- 7) friend_send_request_kind: push doğrudan İstekler sekmesini açar
-- ---------------------------------------------------------------------------

create or replace function public.friend_send_request_kind(p_target_id uuid, p_kind text default 'friend'::text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_kind text := coalesce(nullif(btrim(coalesce(p_kind, '')), ''), 'friend');
  v_target_status public.account_status;
  v_username text;
  v_request public.friendships;
  v_lang text;
begin
  if v_kind not in ('friend', 'dost', 'partner') then
    raise exception 'invalid_kind';
  end if;
  if p_target_id is null then
    raise exception 'invalid_user';
  end if;
  if p_target_id = v_uid then
    raise exception 'cannot_friend_self';
  end if;
  select status into v_target_status from public.profiles_private where user_id = p_target_id;
  if v_target_status is null then
    raise exception 'user_not_found';
  end if;
  if v_target_status <> 'active' then
    raise exception 'user_not_available';
  end if;
  if public.feed_blocked(v_uid, p_target_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  insert into public.friendships (requester_id, addressee_id, status, relation_kind)
  values (v_uid, p_target_id, 'pending', v_kind)
  on conflict do nothing
  returning * into v_request;

  if v_request.id is null then
    -- Bekleyen kendi isteğimiz varsa türünü güncelle; kabul edilmiş ilişkide
    -- tür değişikliği friend_set_kind ile onaya gönderilir.
    update public.friendships
       set relation_kind = v_kind,
           updated_at = now()
     where requester_id = v_uid
       and addressee_id = p_target_id
       and status = 'pending';
    return public.friend_state(p_target_id);
  end if;

  select username into v_username from public.profiles where id = v_uid;
  select language into v_lang from public.profiles_private where user_id = p_target_id;

  if coalesce((select friend_requests from public.push_preferences where user_id = p_target_id), true)
     and exists (
       select 1 from public.push_devices
       where user_id = p_target_id and not disabled
     ) then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_target_id,
      'friend_request',
      'friend_request:' || v_request.id::text,
      jsonb_build_object(
        'title', case
          when v_lang = 'tr' then
            case v_kind
              when 'dost' then 'Yeni dostluk isteği'
              when 'partner' then 'Yeni sevgili isteği'
              else 'Yeni arkadaşlık isteği'
            end
          else
            case v_kind
              when 'dost' then 'New close friend request'
              when 'partner' then 'New partner request'
              else 'New friend request'
            end
        end,
        'body', case
          when v_lang = 'tr' then '@' || coalesce(v_username, 'Sigo') || case v_kind
            when 'dost' then ' sana dostluk isteği gönderdi.'
            when 'partner' then ' sana sevgili isteği gönderdi.'
            else ' sana arkadaşlık isteği gönderdi.'
          end
          else '@' || coalesce(v_username, 'Sigo') || case v_kind
            when 'dost' then ' sent you a close friend request.'
            when 'partner' then ' sent you a partner request.'
            else ' sent you a friend request.'
          end
        end,
        'data', jsonb_build_object(
          'deep_link', '/friends?tab=incoming',
          'type', 'friend_request',
          'request_id', v_request.id::text,
          'user_id', v_uid::text,
          'relation_kind', v_kind
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return jsonb_build_object('state', 'outgoing', 'request_id', v_request.id, 'kind', v_kind);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 8) notifications_on_friendship: bildirim verisi relation_kind taşır
--    (canlı tanıma göre; sadece data jsonb'sine relation_kind eklendi)
-- ---------------------------------------------------------------------------

create or replace function public.notifications_on_friendship()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    if not public.feed_blocked(new.addressee_id, new.requester_id)
       and public.notifications_enabled(new.addressee_id, 'friend_request') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, data
      )
      values (
        new.addressee_id, 'friend_request', new.requester_id, 'friendship', new.id,
        jsonb_build_object(
          'request_id', new.id,
          'user_id', new.requester_id,
          'relation_kind', new.relation_kind
        )
      );
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.status = 'pending'
     and new.status <> 'pending' then
    -- İstek yanıtlandı/iptal edildi: alıcıdaki bekleyen istek bildirimi kalkar.
    delete from public.notifications
    where kind = 'friend_request' and entity_id = new.id;
  end if;

  if tg_op = 'UPDATE'
     and old.status = 'pending'
     and new.status = 'accepted'
     and public.notifications_enabled(new.requester_id, 'friend_accept') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      new.requester_id, 'friend_accept', new.addressee_id, 'profile', new.addressee_id,
      jsonb_build_object(
        'user_id', new.addressee_id,
        'relation_kind', new.relation_kind
      )
    );
  end if;

  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 9) notifications_enqueue_push: friend_accept push metni ilişki türüne göre
--    (canlı tanıma göre; yalnızca friend_accept dalı tür duyarlı oldu)
-- ---------------------------------------------------------------------------

create or replace function public.notifications_enqueue_push()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_lang text;
  v_username text;
  v_title text;
  v_body text;
  v_link text;
  v_post_id text;
  v_preview text;
  v_task_kind text;
  v_finance_kind text;
  v_title_json jsonb;
  v_coins text;
  v_amount text;
  v_relation_kind text;
begin
  -- Push'u başka bir tetikleyici/RPC tarafından üretilen türleri atla.
  if new.kind not in ('like', 'comment', 'friend_accept', 'task', 'finance') then
    return new;
  end if;

  -- Tercih ve cihaz yoksa kuyruk şişirilmez.
  if not public.notifications_enabled(new.user_id, new.kind) then
    return new;
  end if;
  if not exists (
    select 1 from public.push_devices d
    where d.user_id = new.user_id and not d.disabled
  ) then
    return new;
  end if;

  select pp.language into v_lang
  from public.profiles_private pp
  where pp.user_id = new.user_id;
  v_lang := coalesce(nullif(v_lang, ''), 'en');

  if new.actor_id is not null then
    select pr.username into v_username
    from public.profiles pr
    where pr.id = new.actor_id;
  end if;
  v_username := coalesce(nullif(v_username, ''), 'Sigo');

  if new.kind = 'like' then
    v_post_id := new.data ->> 'post_id';
    v_title := case when v_lang = 'tr' then 'Yeni beğeni' else 'New like' end;
    v_body := case
      when v_lang = 'tr' then '@' || v_username || ' gönderini beğendi.'
      else '@' || v_username || ' liked your post.'
    end;
    v_link := case
      when v_post_id is not null then '/post/' || v_post_id
      else '/notifications'
    end;

  elsif new.kind = 'comment' then
    v_post_id := new.data ->> 'post_id';
    v_preview := left(coalesce(new.data ->> 'body', ''), 120);
    v_title := case when v_lang = 'tr' then 'Yeni yorum' else 'New comment' end;
    if v_preview <> '' then
      v_body := '@' || v_username || ': ' || v_preview;
    elsif coalesce((new.data ->> 'reply')::boolean, false) then
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' yorumuna yanıt verdi.'
        else '@' || v_username || ' replied to your comment.'
      end;
    else
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' gönderine yorum yaptı.'
        else '@' || v_username || ' commented on your post.'
      end;
    end if;
    v_link := case
      when v_post_id is not null then '/post/' || v_post_id
      else '/notifications'
    end;

  elsif new.kind = 'friend_accept' then
    v_relation_kind := new.data ->> 'relation_kind';
    if v_relation_kind = 'partner' then
      v_title := case
        when v_lang = 'tr' then 'Sevgili isteğin kabul edildi'
        else 'Partner request accepted'
      end;
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' sevgili isteğini kabul etti.'
        else '@' || v_username || ' accepted your partner request.'
      end;
    elsif v_relation_kind = 'dost' then
      v_title := case
        when v_lang = 'tr' then 'Dostluk isteğin kabul edildi'
        else 'Close friend request accepted'
      end;
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' dostluk isteğini kabul etti.'
        else '@' || v_username || ' accepted your close friend request.'
      end;
    else
      v_title := case
        when v_lang = 'tr' then 'Arkadaşlık isteğin kabul edildi'
        else 'Friend request accepted'
      end;
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' arkadaşlık isteğini kabul etti.'
        else '@' || v_username || ' accepted your friend request.'
      end;
    end if;
    v_link := case
      when v_relation_kind in ('dost', 'partner') then '/u/' || v_username
      else '/friends'
    end;

  elsif new.kind = 'task' then
    v_task_kind := new.data ->> 'task_kind';
    v_title_json := new.data -> 'title';
    if jsonb_typeof(v_title_json) = 'object' then
      v_title := coalesce(
        v_title_json ->> v_lang,
        v_title_json ->> 'en',
        v_title_json ->> 'tr'
      );
    elsif jsonb_typeof(v_title_json) = 'string' then
      v_title := v_title_json #>> '{}';
    end if;

    if v_title is null or v_title = '' then
      v_title := case v_task_kind
        when 'daily_tasks' then
          case when v_lang = 'tr' then 'Günlük görevlerin hazır' else 'Your daily tasks are ready' end
        when 'task_completed' then
          case when v_lang = 'tr' then 'Görev tamamlandı' else 'Task completed' end
        when 'reward_credited' then
          case when v_lang = 'tr' then 'Ödül cüzdanına eklendi' else 'Reward added to your wallet' end
        when 'weekly_expiring' then
          case when v_lang = 'tr' then 'Haftalık görevin süresi doluyor' else 'Weekly task is expiring' end
        when 'campaign_started' then
          case when v_lang = 'tr' then 'Yeni kampanya başladı' else 'A new campaign started' end
        else
          case when v_lang = 'tr' then 'Yeni görev bildirimi' else 'New task notification' end
      end;
    end if;

    v_coins := new.data ->> 'coins';
    if v_task_kind = 'reward_credited' and v_coins is not null then
      v_body := case
        when v_lang = 'tr' then v_coins || ' coin cüzdanına eklendi.'
        else v_coins || ' coins added to your wallet.'
      end;
    elsif v_task_kind = 'task_available' and v_coins is not null then
      v_body := case
        when v_lang = 'tr' then v_coins || ' coin kazanmak için göreve dokun.'
        else 'Tap the task to earn ' || v_coins || ' coins.'
      end;
    else
      v_body := case
        when v_lang = 'tr' then 'Görevlerine göz at.'
        else 'Open your tasks to see the details.'
      end;
    end if;
    v_link := coalesce(nullif(new.data ->> 'deep_link', ''), '/tasks');

  elsif new.kind = 'finance' then
    v_finance_kind := new.data ->> 'finance_kind';
    v_title := case v_finance_kind
      when 'earning_created' then
        case when v_lang = 'tr' then 'Yeni kazanç eklendi' else 'New earnings added' end
      when 'earnings_available' then
        case when v_lang = 'tr' then 'Kazancın çekilebilir durumda' else 'Your earnings are available' end
      when 'wallet_document' then
        case when v_lang = 'tr' then 'Cüzdanına belge eklendi' else 'A document was added to your wallet' end
      when 'coin_purchase' then
        case when v_lang = 'tr' then 'Coinler hesabına yüklendi' else 'Coins added to your account' end
      when 'coin_payment_refunded' then
        case when v_lang = 'tr' then 'Coin yüklemen iade edildi' else 'Coin purchase refunded' end
      when 'refund_clawback' then
        case when v_lang = 'tr' then 'Kazancın geri alındı' else 'Your earnings were reversed' end
      when 'withdrawal_requested' then
        case when v_lang = 'tr' then 'Para çekme talebin alındı' else 'Withdrawal request received' end
      when 'withdrawal_review' then
        case when v_lang = 'tr' then 'Para çekme talebin inceleniyor' else 'Withdrawal under review' end
      when 'withdrawal_approved' then
        case when v_lang = 'tr' then 'Para çekme talebin onaylandı' else 'Withdrawal approved' end
      when 'withdrawal_processing' then
        case when v_lang = 'tr' then 'Ödemen işleniyor' else 'Your payout is processing' end
      when 'withdrawal_completed' then
        case when v_lang = 'tr' then 'Ödemen gönderildi' else 'Your payout was sent' end
      when 'withdrawal_failed' then
        case when v_lang = 'tr' then 'Ödeme tamamlanamadı' else 'Payout could not be completed' end
      when 'withdrawal_rejected' then
        case when v_lang = 'tr' then 'Para çekme talebin reddedildi' else 'Withdrawal rejected' end
      when 'withdrawal_cancelled' then
        case when v_lang = 'tr' then 'Para çekme talebin iptal edildi' else 'Withdrawal cancelled' end
      when 'kyc_pending' then
        case when v_lang = 'tr' then 'Kimlik doğrulaman inceleniyor' else 'Your identity check is under review' end
      when 'kyc_verified' then
        case when v_lang = 'tr' then 'Kimlik doğrulaman tamamlandı' else 'Your identity is verified' end
      when 'kyc_rejected' then
        case when v_lang = 'tr' then 'Kimlik doğrulaman reddedildi' else 'Your identity check was rejected' end
      when 'kyc_resubmission' then
        case when v_lang = 'tr' then 'Kimlik belgeni yeniden yükle' else 'Please upload your ID again' end
      else
        case when v_lang = 'tr' then 'Kazanç bildirimi' else 'Earnings notification' end
    end;

    v_amount := case
      when new.data ->> 'net_minor' is not null
        then to_char((new.data ->> 'net_minor')::numeric / 100, 'FM999999990.00')
      when new.data ->> 'amount_minor' is not null
        then to_char((new.data ->> 'amount_minor')::numeric / 100, 'FM999999990.00')
      else null
    end;

    v_coins := new.data ->> 'coins';
    if v_finance_kind = 'wallet_document' then
      v_body := case
        when v_lang = 'tr' then
          case when coalesce(new.data ->> 'title', '') <> ''
            then 'Cüzdanına yeni bir belge eklendi: ' || (new.data ->> 'title') || '. Görmek için dokun.'
            else 'Cüzdanına yeni bir belge eklendi. Görmek için dokun.'
          end
        else
          case when coalesce(new.data ->> 'title', '') <> ''
            then 'A new document was added to your wallet: ' || (new.data ->> 'title') || '. Tap to view.'
            else 'A new document was added to your wallet. Tap to view.'
          end
      end;
    elsif v_finance_kind = 'coin_purchase' and v_coins is not null then
      v_body := case
        when v_lang = 'tr' then v_coins || ' coin cüzdanına yüklendi.'
        else v_coins || ' coins were added to your wallet.'
      end;
    elsif v_finance_kind = 'coin_payment_refunded' then
      v_body := case
        when v_lang = 'tr' then 'Coin yüklemen için yapılan ödeme iade edildi.'
        else 'The payment for your coin purchase was refunded.'
      end;
    elsif v_finance_kind = 'earning_created' and v_amount is not null then
      v_body := case
        when v_lang = 'tr' then 'Kazancın cüzdanına eklendi: $' || v_amount
        else 'Earnings added to your wallet: $' || v_amount
      end;
    elsif v_finance_kind = 'withdrawal_completed' then
      v_body := case
        when v_lang = 'tr' then
          case when v_amount is not null
            then 'Platform kazancınızı hesabınıza gönderdi: $' || v_amount
              || '. Havale/EFT süreleri bankanıza aittir.'
            else 'Platform kazancınızı hesabınıza gönderdi. Havale/EFT süreleri bankanıza aittir.'
          end
        else
          case when v_amount is not null
            then 'Sigo sent your creator earnings: $' || v_amount
              || '. Bank transfer times depend on your bank.'
            else 'Sigo sent your creator earnings to your account. Bank transfer times depend on your bank.'
          end
      end;
    else
      v_body := case
        when v_lang = 'tr' then 'Cüzdanındaki son hareketi görmek için dokun.'
        else 'Tap to see the latest wallet activity.'
      end;
    end if;

    v_link := case
      when v_finance_kind = 'wallet_document' then
        case when coalesce(new.data ->> 'document_id', '') <> ''
          then '/wallet?tab=documents&doc=' || (new.data ->> 'document_id')
          else '/wallet?tab=documents'
        end
      when v_finance_kind = 'coin_purchase' then '/wallet'
      when v_finance_kind like 'withdrawal%' then '/earnings/withdrawals'
      when v_finance_kind like 'kyc%' then '/earnings/kyc'
      else '/earnings/history'
    end;
  end if;

  if v_title is null or v_title = '' or v_body is null or v_body = '' then
    return new;
  end if;
  if v_link is null or v_link !~ '^/' then
    v_link := '/notifications';
  end if;

  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  values (
    new.user_id,
    new.kind,
    'notification:' || new.id::text,
    jsonb_build_object(
      'title', v_title,
      'body', v_body,
      'data', jsonb_build_object(
        'deep_link', v_link,
        'type', new.kind,
        'notification_id', new.id::text
      )
    )
  )
  on conflict (dedupe_key) do nothing;

  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------

revoke all on function public.friend_state(uuid) from public, anon;
grant execute on function public.friend_state(uuid) to authenticated, service_role;

revoke all on function public.friend_respond_kind(uuid, boolean) from public, anon;
grant execute on function public.friend_respond_kind(uuid, boolean) to authenticated, service_role;

revoke all on function public.friend_cancel_kind(uuid) from public, anon;
grant execute on function public.friend_cancel_kind(uuid) to authenticated, service_role;

revoke all on function public.friend_set_kind(uuid, text) from public, anon;
grant execute on function public.friend_set_kind(uuid, text) to authenticated, service_role;

revoke all on function public.friend_remove(uuid) from public, anon;
grant execute on function public.friend_remove(uuid) to authenticated, service_role;

revoke all on function public.friend_send_request_kind(uuid, text) from public, anon;
grant execute on function public.friend_send_request_kind(uuid, text) to authenticated, service_role;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270307000000', 'friend_kind_approval')
on conflict (version) do update set name = excluded.name;
