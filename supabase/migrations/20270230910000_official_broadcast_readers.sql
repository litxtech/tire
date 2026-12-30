-- =============================================================================
-- 20270230910000_official_broadcast_readers.sql
--
-- Sigo (@sigo) toplu mesajlarını okuyan hesapların listesi.
--
-- Okuma ölçütü:
--   1) message_receipts.read_at doluysa (uygulama okundu bilgisini açıksa), veya
--   2) conversation_participants.last_read_at mesajın oluşturulma zamanına eşit
--      ya da sonrasındaysa (okundu bilgisi kapalı kullanıcılar dahil).
-- Gönderim anında official_deliver hem konuşmayı hem iki katılımcının makbuz
-- satırını oluşturur; bu yüzden her hedef için tek bir hedef satırı vardır.
--
-- Yeni RPC'ler:
--   admin_official_broadcast_read_stats(p_broadcast_id uuid default null)
--     -> kampanya başına gönderilen / okuyan / okumayan sayıları
--   admin_official_broadcast_readers(p_broadcast_id, p_search, p_limit, p_offset)
--     -> yalnızca okuyan hesaplar; arama ve sayfalama destekli
--
-- Yetki: official_messages.view
-- =============================================================================

begin;

create or replace function public.admin_official_broadcast_read_stats(
  p_broadcast_id uuid default null
)
returns table (
  broadcast_id uuid,
  sent_count integer,
  read_count integer,
  unread_count integer
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
begin
  perform public.admin_require('official_messages.view');

  if p_broadcast_id is not null
     and not exists (select 1 from public.official_broadcasts b where b.id = p_broadcast_id) then
    raise exception 'broadcast_not_found' using errcode = 'P0002';
  end if;

  return query
  with rows as (
    select
      r.broadcast_id,
      coalesce(
        rc.read_at,
        case
          when m.created_at is not null and cp.last_read_at >= m.created_at
            then cp.last_read_at
        end
      ) as read_at
    from public.official_broadcast_recipients r
    join public.messages m on m.id = r.message_id
    left join public.message_receipts rc
      on rc.message_id = r.message_id and rc.user_id = r.user_id
    left join public.conversation_participants cp
      on cp.conversation_id = r.conversation_id and cp.user_id = r.user_id
    where r.status = 'sent'
      and (p_broadcast_id is null or r.broadcast_id = p_broadcast_id)
  )
  select
    rows.broadcast_id,
    count(*)::integer as sent_count,
    count(*) filter (where rows.read_at is not null)::integer as read_count,
    count(*) filter (where rows.read_at is null)::integer as unread_count
  from rows
  group by rows.broadcast_id;
end;
$function$;

create or replace function public.admin_official_broadcast_readers(
  p_broadcast_id uuid,
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  country_code text,
  read_at timestamp with time zone,
  sent_at timestamp with time zone,
  message_id uuid,
  conversation_id uuid,
  total bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_like text;
begin
  perform public.admin_require('official_messages.view');

  if not exists (select 1 from public.official_broadcasts b where b.id = p_broadcast_id) then
    raise exception 'broadcast_not_found' using errcode = 'P0002';
  end if;

  v_like := case
    when v_search is null then null
    else '%' || replace(replace(replace(lower(v_search), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  end;

  return query
  with reader_rows as (
    select
      r.user_id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.country_code::text as country_code,
      r.sent_at,
      r.message_id,
      r.conversation_id,
      coalesce(
        rc.read_at,
        case
          when m.created_at is not null and cp.last_read_at >= m.created_at
            then cp.last_read_at
        end
      ) as read_at
    from public.official_broadcast_recipients r
    join public.profiles p on p.id = r.user_id
    join public.messages m on m.id = r.message_id
    left join public.message_receipts rc
      on rc.message_id = r.message_id and rc.user_id = r.user_id
    left join public.conversation_participants cp
      on cp.conversation_id = r.conversation_id and cp.user_id = r.user_id
    where r.broadcast_id = p_broadcast_id
      and r.status = 'sent'
  ),
  readers as (
    select rr.*
    from reader_rows rr
    where rr.read_at is not null
      and (
        v_like is null
        or coalesce(rr.username, '') ilike v_like escape '\'
        or coalesce(rr.first_name, '') ilike v_like escape '\'
        or coalesce(rr.last_name, '') ilike v_like escape '\'
        or btrim(coalesce(rr.first_name, '') || ' ' || coalesce(rr.last_name, '')) ilike v_like escape '\'
        or rr.user_id::text ilike v_like escape '\'
      )
  )
  select
    readers.user_id,
    readers.username,
    readers.first_name,
    readers.last_name,
    readers.avatar_url,
    readers.country_code,
    readers.read_at,
    readers.sent_at,
    readers.message_id,
    readers.conversation_id,
    count(*) over () as total
  from readers
  order by readers.read_at desc, readers.user_id
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$function$;

revoke all on function public.admin_official_broadcast_read_stats(uuid) from public;
grant execute on function public.admin_official_broadcast_read_stats(uuid) to authenticated;

revoke all on function public.admin_official_broadcast_readers(uuid, text, integer, integer) from public;
grant execute on function public.admin_official_broadcast_readers(uuid, text, integer, integer) to authenticated;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230910000', 'official_broadcast_readers')
on conflict (version) do nothing;

commit;
