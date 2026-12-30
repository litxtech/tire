-- Cüzdan belgeleri: yönetim kullanıcı cüzdanına ödeme dekontu, gönderim belgesi
-- veya resmi belge (görsel/PDF) ekler; kullanıcıya bildirim gider ve belge
-- cüzdandaki "Belgeler" sekmesinde açılır. Ayrıca cüzdan PDF çıktıları için
-- gönderilen hediyeleri dönen RPC burada tanımlanır.
--
-- Canlı tanımlar kontrol edildi: notifications_enqueue_push() ve
-- erase_financial_records(uuid) canlı pg_get_functiondef çıktısından yalnızca
-- gerekli dallar eklenerek yeniden tanımlandı (bkz. dosya sonu).

-- ---------------------------------------------------------------------------
-- 1) Tablo
-- ---------------------------------------------------------------------------
create table if not exists public.wallet_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  title text not null,
  note text,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null,
  original_name text,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint wallet_documents_kind_check check (kind in ('receipt', 'transfer', 'official', 'other')),
  constraint wallet_documents_title_check check (char_length(btrim(title)) between 2 and 120),
  constraint wallet_documents_note_check check (note is null or char_length(note) <= 500),
  constraint wallet_documents_mime_check check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  constraint wallet_documents_size_check check (size_bytes between 1 and 10485760)
);

create index if not exists wallet_documents_user_created_idx
  on public.wallet_documents (user_id, created_at desc);

alter table public.wallet_documents enable row level security;

revoke all on public.wallet_documents from public, anon, authenticated;
grant select on public.wallet_documents to authenticated;

drop policy if exists wallet_documents_owner_select on public.wallet_documents;
create policy wallet_documents_owner_select on public.wallet_documents
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.admin_has_permission('users.wallet_documents.manage')
  );

-- ---------------------------------------------------------------------------
-- 2) Yönetim izni
-- ---------------------------------------------------------------------------
insert into public.admin_permissions_catalog (permission, description)
values (
  'users.wallet_documents.manage',
  'Kullanıcı cüzdanına ödeme dekontu, gönderim belgesi veya resmi belge ekleme ve silme'
)
on conflict (permission) do update set description = excluded.description;

insert into public.admin_role_permissions (role, permission)
select r.role, 'users.wallet_documents.manage'
from (values
  ('admin'::public.admin_role),
  ('finance'::public.admin_role)
) as r(role)
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 3) Depolama kovası ve politikaları
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wallet-documents',
  'wallet-documents',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists wallet_documents_storage_read on storage.objects;
create policy wallet_documents_storage_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'wallet-documents'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.admin_has_permission('users.wallet_documents.manage')
    )
  );

drop policy if exists wallet_documents_storage_upload on storage.objects;
create policy wallet_documents_storage_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'wallet-documents'
    and public.admin_has_permission('users.wallet_documents.manage')
  );

drop policy if exists wallet_documents_storage_delete on storage.objects;
create policy wallet_documents_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'wallet-documents'
    and public.admin_has_permission('users.wallet_documents.manage')
  );

-- ---------------------------------------------------------------------------
-- 4) Silinen belgenin dosyasını kovadan temizle
-- ---------------------------------------------------------------------------
create or replace function public.wallet_documents_delete_storage_object()
returns trigger
language plpgsql
security definer
set search_path = public, storage, pg_temp
as $$
begin
  delete from storage.objects
   where bucket_id = 'wallet-documents'
     and name = old.storage_path;
  return old;
end;
$$;

revoke all on function public.wallet_documents_delete_storage_object() from public, anon, authenticated;

drop trigger if exists wallet_documents_delete_storage_object on public.wallet_documents;
create trigger wallet_documents_delete_storage_object
  after delete on public.wallet_documents
  for each row execute function public.wallet_documents_delete_storage_object();

-- ---------------------------------------------------------------------------
-- 5) Kullanıcı RPC'leri
-- ---------------------------------------------------------------------------
create or replace function public.my_sent_gifts(p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 500));
  v_items jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(jsonb_agg(item order by item_created_at desc), '[]'::jsonb)
    into v_items
  from (
    select
      jsonb_build_object(
        'id', gt.id,
        'gift_id', gt.gift_id,
        'gift_name_tr', gc.name_tr,
        'gift_name_en', gc.name_en,
        'rarity', gt.rarity,
        'quantity', gt.quantity,
        'unit_price', gt.unit_price,
        'total_coins', gt.total_coins,
        'status', gt.status,
        'context', case
          when gt.live_room_id is not null then 'live'
          when gt.call_id is not null then 'call'
          when gt.post_id is not null then 'post'
          when gt.conversation_id is not null then 'chat'
          else 'other'
        end,
        'recipient', case when pr.id is null then null else jsonb_build_object(
          'id', pr.id,
          'username', pr.username,
          'first_name', pr.first_name,
          'last_name', pr.last_name
        ) end,
        'created_at', gt.created_at
      ) as item,
      gt.created_at as item_created_at
    from public.gift_transactions gt
    join public.gift_catalog gc on gc.id = gt.gift_id
    left join public.profiles pr on pr.id = gt.recipient_id
    where gt.sender_id = v_uid
    order by gt.created_at desc
    limit v_limit
  ) rows;

  return jsonb_build_object('items', v_items);
end;
$$;

revoke all on function public.my_sent_gifts(integer) from public, anon;
grant execute on function public.my_sent_gifts(integer) to authenticated, service_role;

create or replace function public.my_wallet_documents()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_items jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', d.id,
        'kind', d.kind,
        'title', d.title,
        'note', d.note,
        'storage_path', d.storage_path,
        'mime_type', d.mime_type,
        'size_bytes', d.size_bytes,
        'original_name', d.original_name,
        'created_at', d.created_at
      )
      order by d.created_at desc
    ),
    '[]'::jsonb
  )
    into v_items
  from public.wallet_documents d
  where d.user_id = v_uid;

  return jsonb_build_object('items', v_items);
end;
$$;

revoke all on function public.my_wallet_documents() from public, anon;
grant execute on function public.my_wallet_documents() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6) Yönetim RPC'leri
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_wallet_documents(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_items jsonb;
begin
  perform public.admin_require('users.wallet_documents.manage');
  if p_user_id is null then
    raise exception 'invalid_user_id';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', d.id,
        'kind', d.kind,
        'title', d.title,
        'note', d.note,
        'storage_path', d.storage_path,
        'mime_type', d.mime_type,
        'size_bytes', d.size_bytes,
        'original_name', d.original_name,
        'created_at', d.created_at,
        'uploaded_by', d.uploaded_by,
        'uploader_username', pr.username
      )
      order by d.created_at desc
    ),
    '[]'::jsonb
  )
    into v_items
  from public.wallet_documents d
  left join public.profiles pr on pr.id = d.uploaded_by
  where d.user_id = p_user_id;

  return jsonb_build_object('items', v_items);
end;
$$;

revoke all on function public.admin_list_wallet_documents(uuid) from public, anon;
grant execute on function public.admin_list_wallet_documents(uuid) to authenticated, service_role;

create or replace function public.admin_add_wallet_document(
  p_user_id uuid,
  p_kind text,
  p_title text,
  p_note text,
  p_storage_path text,
  p_mime_type text,
  p_size_bytes bigint,
  p_original_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_kind text := lower(btrim(coalesce(p_kind, '')));
  v_title text := btrim(coalesce(p_title, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_mime text := lower(btrim(coalesce(p_mime_type, '')));
  v_path text := btrim(coalesce(p_storage_path, ''));
  v_original text := nullif(left(btrim(coalesce(p_original_name, '')), 160), '');
  v_id uuid;
  v_created_at timestamptz;
begin
  perform public.admin_require('users.wallet_documents.manage');
  if p_user_id is null then
    raise exception 'invalid_user_id';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;
  if v_kind not in ('receipt', 'transfer', 'official', 'other') then
    raise exception 'invalid_document_kind';
  end if;
  if char_length(v_title) < 2 or char_length(v_title) > 120 then
    raise exception 'invalid_document_title';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'invalid_document_note';
  end if;
  if v_mime not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then
    raise exception 'invalid_document_type';
  end if;
  if p_size_bytes is null or p_size_bytes < 1 or p_size_bytes > 10485760 then
    raise exception 'invalid_document_size';
  end if;
  -- Yol daima "<kullanıcı uuid>/<dosya>" biçimindedir; kullanıcı klasörü
  -- dışına veya üst dizine yazılamaz.
  if v_path = '' or split_part(v_path, '/', 1) <> p_user_id::text then
    raise exception 'invalid_document_path';
  end if;
  if v_path !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9_-]{0,80}(\.[A-Za-z0-9]{1,8})?$' then
    raise exception 'invalid_document_path';
  end if;
  -- Dosya gerçekten kovaya yüklenmiş olmalı; boş kayıt açılmaz.
  if not exists (
    select 1 from storage.objects o
     where o.bucket_id = 'wallet-documents' and o.name = v_path
  ) then
    raise exception 'document_file_missing';
  end if;

  insert into public.wallet_documents (
    user_id, kind, title, note, storage_path, mime_type, size_bytes, original_name, uploaded_by
  )
  values (
    p_user_id, v_kind, v_title, v_note, v_path, v_mime, p_size_bytes, v_original, auth.uid()
  )
  returning id, created_at into v_id, v_created_at;

  perform public.notify_finance(
    p_user_id,
    'wallet_document',
    jsonb_build_object('document_id', v_id, 'document_kind', v_kind, 'title', v_title)
  );

  perform public.admin_log(
    'wallet_document_added',
    'wallet_documents',
    v_id::text,
    null,
    jsonb_build_object(
      'target_user_id', p_user_id,
      'kind', v_kind,
      'title', v_title,
      'note', v_note,
      'mime_type', v_mime,
      'size_bytes', p_size_bytes,
      'storage_path', v_path
    ),
    v_title
  );

  return jsonb_build_object('id', v_id, 'created_at', v_created_at);
end;
$$;

revoke all on function public.admin_add_wallet_document(uuid, text, text, text, text, text, bigint, text) from public, anon;
grant execute on function public.admin_add_wallet_document(uuid, text, text, text, text, text, bigint, text) to authenticated, service_role;

create or replace function public.admin_delete_wallet_document(p_document_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_doc public.wallet_documents%rowtype;
begin
  perform public.admin_require('users.wallet_documents.manage');
  if p_document_id is null then
    raise exception 'invalid_document_id';
  end if;

  select * into v_doc from public.wallet_documents where id = p_document_id for update;
  if not found then
    raise exception 'wallet_document_not_found';
  end if;

  delete from public.wallet_documents where id = p_document_id;

  perform public.admin_log(
    'wallet_document_deleted',
    'wallet_documents',
    p_document_id::text,
    jsonb_build_object(
      'target_user_id', v_doc.user_id,
      'kind', v_doc.kind,
      'title', v_doc.title,
      'note', v_doc.note,
      'mime_type', v_doc.mime_type,
      'size_bytes', v_doc.size_bytes,
      'storage_path', v_doc.storage_path
    ),
    null,
    v_doc.title
  );

  return jsonb_build_object('id', p_document_id, 'storage_path', v_doc.storage_path);
end;
$$;

revoke all on function public.admin_delete_wallet_document(uuid) from public, anon;
grant execute on function public.admin_delete_wallet_document(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7) Finans bildirim türüne wallet_document ekle
-- ---------------------------------------------------------------------------
alter table public.finance_notifications drop constraint if exists finance_notifications_kind_check;
alter table public.finance_notifications
  add constraint finance_notifications_kind_check check (
    kind = any (array[
      'earning_created',
      'earnings_available',
      'withdrawal_requested',
      'withdrawal_review',
      'withdrawal_approved',
      'withdrawal_processing',
      'withdrawal_completed',
      'withdrawal_failed',
      'withdrawal_rejected',
      'withdrawal_cancelled',
      'kyc_pending',
      'kyc_verified',
      'kyc_rejected',
      'kyc_resubmission',
      'refund_clawback',
      'coin_payment_refunded',
      'coin_purchase',
      'wallet_document'
    ]::text[])
  );

-- ---------------------------------------------------------------------------
-- 8) Bildirim metni ve bağlantısı (canlı tanımdan yamalı)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notifications_enqueue_push()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    v_title := case
      when v_lang = 'tr' then 'Arkadaşlık isteğin kabul edildi'
      else 'Friend request accepted'
    end;
    v_body := case
      when v_lang = 'tr' then '@' || v_username || ' arkadaşlık isteğini kabul etti.'
      else '@' || v_username || ' accepted your friend request.'
    end;
    v_link := '/friends';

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
-- 9) Hesap silme: cüzdan belgelerini de temizle (canlı tanımdan yamalı)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.erase_financial_records(p_uid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'storage', 'pg_temp'
AS $function$
declare
  v_open_withdrawals boolean;
  v_ledger integer := 0;
  v_ledger_left integer := 0;
  v_charges integer := 0;
  v_payments integer := 0;
  v_rewards integer := 0;
  v_wallet_coins integer := 0;
  v_private_purchases integer := 0;
  v_voice_unlocks integer := 0;
  v_wallet_docs integer := 0;
begin
  if p_uid is null then
    raise exception 'invalid_user';
  end if;

  -- Uçan ödeme/ödeme talebi varsa kazanç defteri kanıt olarak kalır.
  select exists (
    select 1 from public.withdrawal_requests wr
     where wr.user_id = p_uid and wr.resolved_at is null
  ) into v_open_withdrawals;

  select count(*) into v_ledger from public.coin_ledger where user_id = p_uid;

  -- Sohbet medyası 30 günlük itiraz süresi sonrası kuyruğa girer.
  perform public.queue_media_purge(p_uid, 'financial');

  perform set_config('app.erasure', 'on', true);

  -- Cüzdan belgeleri (dekont / resmi belge) kişisel veri taşır. Satır silinince
  -- AFTER DELETE tetikleyicisi dosyayı storage.objects üzerinden de kaldırır.
  select count(*) into v_wallet_docs from public.wallet_documents where user_id = p_uid;
  delete from public.wallet_documents where user_id = p_uid;

  -- task_rewards <-> coin_ledger arasında karşılıklı RESTRICT FK döngüsü var.
  -- Döngü task_rewards tarafından kırılır; coin_ledger.task_reward_id
  -- boşaltılmaz, çünkü coin_ledger_relation beklemesi entry_type
  -- 'task_reward' satırının en az bir bağ taşımasını zorunlu kılıyor ve
  -- boşaltma 23514 ile tüm mali silmeyi iptal ediyordu (canlı testte görüldü).
  -- Bekleyen ödeme talebi olan hesapta görev ödülleri ve defter satırları
  -- kazancın dayanağı olarak kalır; kimlik zaten silinmiş profil maskeyle
  -- örtüldüğü için kişisel veri taşımazlar.
  if not v_open_withdrawals then
    select count(*) into v_rewards
      from public.task_rewards where user_id = p_uid;

    update public.task_rewards tr
       set ledger_id = null
     where tr.user_id = p_uid and tr.ledger_id is not null;

    delete from public.coin_ledger cl
     where cl.task_reward_id in (
       select tr.id from public.task_rewards tr where tr.user_id = p_uid
     );

    delete from public.task_rewards where user_id = p_uid;
  end if;

  if v_open_withdrawals then
    -- IBAN ve hesap bilgisi silinir, talep ve kazanç satırları kalır.
    -- account_holder/bank_name NOT NULL, payout_methods_channel ise
    -- iban <-> account_number tekini zorunlu tutuyor; bu yüzden maskeleme
    -- boşaltarak değil yer tutucuyla yapılır (canlı testte 23502/23514
    -- verildiği için bu şekli aldı).
    update public.payout_methods
       set account_holder = 'REDACTED',
           bank_name = 'REDACTED',
           iban = case when iban is not null then 'REDACTED' else null end,
           account_number = case when account_number is not null then 'REDACTED' else null end,
           bank_address = null,
           updated_at = now()
     where user_id = p_uid;

    -- Talep satırı kanıt olarak kalsa da içindeki IBAN kopyası aynı kişisel
    -- veridir; anahtar adı korunarak maskelenir.
    update public.withdrawal_requests
       set payout_snapshot = coalesce((
             select jsonb_object_agg(k, case
                      when k in ('iban', 'account_number', 'account_holder',
                                 'bank_name', 'bank_address', 'holder')
                        then '"REDACTED"'::jsonb else v end)
             from jsonb_each(payout_snapshot) as t(k, v)
           ), '{}'::jsonb),
           updated_at = now()
     where user_id = p_uid;
  else
    delete from public.earnings_releases where user_id = p_uid;
    delete from public.commission_ledger where callee_id = p_uid;
    -- Kendi kazanç satırları önce gider: call_charges üzerindeki
    -- earnings_ledger_call_charge_id_fkey (RESTRICT) aksi halde ücret
    -- silmeyi iptal ettiriyor (canlı testte 23503 görüldü).
    delete from public.earnings_ledger where user_id = p_uid;

    -- Silinecek ücretin dayandığı coin_ledger satırı KALIR: o satır çağıran
    -- kullanıcının kendi harcama kanıtıdır ve RESTRICT FK ile ücreti tutar.
    -- Böyle bir satır varsa ücret silinmez (ürün kararı: karşı tarafın
    -- kaydına dokunma), fonksiyon 23503 ile iptal olmaz.
    select count(*) into v_charges
      from public.call_charges cc
     where cc.callee_id = p_uid
       and not exists (
         select 1 from public.earnings_ledger el
          where el.call_charge_id = cc.id
            and el.user_id <> p_uid
       )
       and not exists (
         select 1 from public.coin_ledger cl
          where cl.call_charge_id = cc.id
            and cl.user_id <> p_uid
       );

    delete from public.call_charges cc
     where cc.callee_id = p_uid
       and not exists (
         select 1 from public.earnings_ledger el
          where el.call_charge_id = cc.id
            and el.user_id <> p_uid
       )
       and not exists (
         select 1 from public.coin_ledger cl
          where cl.call_charge_id = cc.id
            and cl.user_id <> p_uid
       );

    -- cc.caller_id = p_uid olan çağrı ücretleri KALIR: o kayıt karşı
    -- kullanıcının kazancının dayanağıdır (ürün kararı).
    delete from public.earnings_ledger where user_id = p_uid;

    delete from public.withdrawal_events where user_id = p_uid;
    delete from public.withdrawal_requests where user_id = p_uid;
    delete from public.payout_methods where user_id = p_uid;
    delete from public.earnings_wallets where user_id = p_uid;
  end if;

  -- Satın alma tarafı: son 90 günün ödemeleri iade eşleştirmesi için durur.
  delete from public.payment_events pe
   where pe.payment_id in (
     select pp.id from public.payments pp
      where pp.user_id = p_uid
        and (pp.paid_at is null or pp.paid_at < now() - interval '90 days')
   );

  delete from public.payment_refunds pr
   where pr.payment_id in (
     select pp.id from public.payments pp
      where pp.user_id = p_uid
        and (pp.paid_at is null or pp.paid_at < now() - interval '90 days')
   );

  select count(*) into v_payments from public.payments pp
   where pp.user_id = p_uid
     and (pp.paid_at is null or pp.paid_at < now() - interval '90 days');

  delete from public.coin_ledger cl
   where cl.user_id = p_uid
     and (cl.payment_id is null
          or not exists (
            select 1 from public.payments pp
             where pp.id = cl.payment_id
               and pp.paid_at >= now() - interval '90 days'
          ))
     -- Bekleyen ödeme talebi olan hesapta task_rewards satırları kanıt olarak
     -- duruyor; onların defter satırı silinirse RESTRICT FK fonksiyonu
     -- iptal ettirir (canlı testte 23503 görüldü).
     and not exists (
       select 1 from public.task_rewards tr where tr.ledger_id = cl.id
     );

  delete from public.payments pp
   where pp.user_id = p_uid
     and (pp.paid_at is null or pp.paid_at < now() - interval '90 days');

  select coalesce(sum(total_coins), 0) into v_wallet_coins
    from public.coin_wallets where user_id = p_uid;

  delete from public.coin_wallets where user_id = p_uid;

  if not v_open_withdrawals then
    -- Bağlı defter satırları silindiyse kalan coin_ledger satırları da gider.
    delete from public.coin_ledger where user_id = p_uid;

    -- Özel fotoğraf satın alma kayıtları mali kayıttır; çağıran tarafta
    -- (alıcı ya da satıcı) temizlenir. İlan satırı varsa erişimi zaten
    -- kapatılmıştır; karşı tarafın defterindeki bağ bozulmaz.
    delete from public.private_photo_purchases pu
     where pu.buyer_id = p_uid or pu.seller_id = p_uid;
    get diagnostics v_private_purchases = row_count;

    -- Mikrofon açma kayıtları defter satırlarından sonra silinir;
    -- coin_ledger.call_voice_unlock_id RESTRICT bağı buna izin verir.
    delete from public.call_voice_unlocks vu
     where vu.user_id = p_uid;
    get diagnostics v_voice_unlocks = row_count;
  end if;

  select count(*) into v_ledger_left from public.coin_ledger where user_id = p_uid;

  perform set_config('app.erasure', 'off', true);

  return jsonb_build_object(
    'coin_ledger_deleted', greatest(0, v_ledger - v_ledger_left),
    'coin_ledger_retained', v_ledger_left,
    'task_rewards_deleted', v_rewards,
    'call_charges_deleted', v_charges,
    'payments_deleted', v_payments,
    'private_purchases_deleted', v_private_purchases,
    'voice_unlocks_deleted', v_voice_unlocks,
    'coins_forfeited', v_wallet_coins,
    'wallet_documents_deleted', v_wallet_docs,
    'earnings_retained_for_withdrawal', v_open_withdrawals
  );
end;
$function$;
