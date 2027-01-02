-- ===========================================================================
-- GRUP SESLİ SOHBET — ÖRNEK (DEMO) KATILIMCILAR
--
-- Aktif grup/ajans odalarına, sesli sohbet şeridi ilk açılışta dolu görünsün
-- diye `room_voice_samples` tablosuna örnek katılımcılar ekler:
--   * Yalnız arşivlenmemiş, doğrudan olmayan odalar,
--   * yalnız o odanın aktif üyesi, avatarı olan ve sistem hesapları
--     (sigo / sigooffical / sigo_official) dışındaki profiller,
--   * en az 2 uygun üyesi olan odalara en fazla 4 örnek satır,
--   * "Sigo Yayıncılar" cinsiyet kapısı korunur.
--
-- Örnek satırlar `room_voice_participants` tablosuna hiç karışmaz: gerçek bir
-- kullanıcı sohbete katıldığında payload onun gerçek satırını örnek satırın
-- önüne alır, ayrıldığında örnek avatar geri görünür.
--
-- Idempotent: tekrar çalıştırmak yeni satır eklemez (on conflict do nothing).
-- ===========================================================================

begin;

with eligible as (
  select
    c.id as conversation_id,
    cp.user_id,
    row_number() over (
      partition by c.id
      order by cp.joined_at asc nulls last, cp.user_id
    ) as rn,
    count(*) over (partition by c.id) as total
  from public.conversations c
  join public.conversation_participants cp
    on cp.conversation_id = c.id
  join public.profiles pr
    on pr.id = cp.user_id
  where c.kind <> 'direct'
    and c.archived_at is null
    and cp.left_at is null
    and cp.banned_at is null
    and cp.deleted_at is null
    and pr.avatar_url is not null
    and pr.avatar_url <> ''
    and lower(coalesce(pr.username, '')) not in ('sigo', 'sigooffical', 'sigo_official')
    and (
      coalesce(c.settings ->> 'system_room', '') <> 'publishers'
      or not public.publishers_room_gender_blocked(cp.user_id)
    )
)
insert into public.room_voice_samples (conversation_id, user_id, muted, joined_at)
select
  e.conversation_id,
  e.user_id,
  (e.rn = 2) as muted,
  now() - (e.rn * interval '4 minutes') as joined_at
from eligible e
where e.total >= 2
  and e.rn <= 4
on conflict (conversation_id, user_id) do nothing;

select pg_notify('pgrst', 'reload schema');

commit;
