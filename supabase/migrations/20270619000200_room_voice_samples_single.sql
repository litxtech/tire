-- ===========================================================================
-- GRUP SESLİ SOHBET — TEK UYGUN ÜYELİ ODALAR İÇİN ÖRNEK KATILIMCI
--
-- `20270619000100_room_voice_samples.sql` yalnız en az 2 uygun üyesi olan
-- odalara örnek ekledi. Bu göç, tam 1 uygun üyesi olan odalara (ör. Sigooffical)
-- tek örnek avatar ekler; böylece her aktif grup/ajans odasının sesli sohbet
-- şeridi ilk açılışta dolu görünür. Idempotent.
-- ===========================================================================

begin;

with eligible as (
  select
    c.id as conversation_id,
    cp.user_id,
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
select e.conversation_id, e.user_id, false, now()
from eligible e
where e.total = 1
on conflict (conversation_id, user_id) do nothing;

select pg_notify('pgrst', 'reload schema');

commit;
