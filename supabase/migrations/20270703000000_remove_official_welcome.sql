-- ============================================================================
-- 20270703000000_remove_official_welcome.sql
--
-- @sigo resmî hesabının yeni kullanıcılara otomatik gönderdiği karşılama
-- ("hoş geldin") mesajı kaldırılır:
--   1) profiles_private üzerindeki official_welcome tetikleyicisi düşürülür;
--      bundan sonra kayıt/onboarding sırasında otomatik karşılama mesajı ve
--      bildirimi oluşmaz. Manuel @sigo gönderimleri ve diğer tetikleyiciler
--      etkilenmez.
--   2) Daha önce otomatik gönderilmiş tüm karşılama mesajları, bunlara ait
--      bildirimler, bekleyen push kuyruğu kayıtları ve official_message_log
--      satırları silinir. Mesajı kalmayan ve siparişe bağlı olmayan bire bir
--      sohbetler kaldırılır; kalan sohbetlerin son mesaj özeti güncellenir.
-- Şablon tablosu ve manuel gönderim altyapısı korunur.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Otomatik karşılama gönderimini durdur
-- ---------------------------------------------------------------------------
drop trigger if exists profiles_private_official_welcome on public.profiles_private;

-- ---------------------------------------------------------------------------
-- 2) Gönderilmiş otomatik karşılama mesajlarını temizle
-- ---------------------------------------------------------------------------
create temporary table _ow_welcome_msgs on commit drop as
select m.id as message_id, m.conversation_id
from public.official_message_log l
join public.messages m on m.id = l.message_id
where l.kind = 'welcome';

create temporary table _ow_affected_convs on commit drop as
select distinct conversation_id
from _ow_welcome_msgs;

-- Silinecek iletilere ait bekleyen push bildirimleri.
delete from public.push_queue pq
using _ow_welcome_msgs t
where pq.dedupe_key like 'message:' || t.message_id::text || ':%'
   or pq.payload -> 'data' ->> 'message_id' = t.message_id::text;

-- Karşılama bildirimleri.
delete from public.notifications n
where n.entity_type = 'official_welcome'
   or n.data ->> 'source' = 'official_welcome';

delete from public.messages m
using _ow_welcome_msgs t
where m.id = t.message_id;

delete from public.official_message_log
where kind = 'welcome';

-- Etkilenen sohbetlerin son mesaj özetini kalan canlı mesaja göre yenile.
with latest as (
  select distinct on (m.conversation_id)
    m.conversation_id,
    m.created_at,
    m.kind,
    m.body
  from public.messages m
  join _ow_affected_convs a on a.conversation_id = m.conversation_id
  where m.deleted_at is null
    and not coalesce(m.deleted_for_all, false)
  order by m.conversation_id, m.created_at desc, m.id desc
)
update public.conversations c
   set last_message_at = latest.created_at,
       last_message_preview = case
         when latest.conversation_id is null then null
         else left(regexp_replace(coalesce(latest.body, ''), '\s+', ' ', 'g'), 140)
       end,
       last_message_kind = latest.kind
  from _ow_affected_convs a
  left join latest on latest.conversation_id = a.conversation_id
 where c.id = a.conversation_id;

-- Karşılama mesajı dışında içeriği kalmayan ve siparişe bağlı olmayan
-- bire bir sohbetleri sil.
delete from public.conversations c
using _ow_affected_convs a
where c.id = a.conversation_id
  and c.kind = 'direct'
  and not exists (
    select 1 from public.messages m where m.conversation_id = c.id
  )
  and not exists (
    select 1 from public.seller_orders o where o.conversation_id = c.id
  );

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270703000000', 'remove_official_welcome')
on conflict (version) do update set name = excluded.name;

commit;
