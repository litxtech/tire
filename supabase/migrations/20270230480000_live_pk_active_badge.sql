-- =============================================================================
-- 20270230480000_live_pk_active_badge.sql
--
-- Canlı kartlardaki PK rozeti yalnızca gerçekten süren maçta görünsün.
--
-- `invite_live_pk` daveti açtığı anda davet eden odanın `pk_battle_id`
-- sütununu dolduruyor (ikinci daveti engellemek için). `build_live_receipt`
-- de bu sütunu olduğu gibi karta yazıyordu; böylece henüz kabul edilmemiş,
-- hatta karşı tarafa ulaşmamış bir davet listede "PK" rozeti gibi
-- görünüyordu. Oysa maç ancak davet kabul edilince başlar.
--
-- Çözüm: kart paketindeki `pk_battle_id` yalnızca eşleşme `active`
-- durumundayken dolu döner. Bekleyen davet yine `live_rooms.pk_battle_id`
-- üzerinde durur; davet/maç ekranı ve kilit kontrolleri değişmez.
-- =============================================================================

begin;

create or replace function public.build_live_receipt(p_live_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'v', 1,
    'live_id', lr.id,
    'room_name', lr.room_name,
    'host_id', lr.host_id,
    'host', public.build_live_host(lr.host_id),
    'title', lr.title,
    'description', lr.description,
    'status', lr.status,
    'started_at', lr.started_at,
    'ended_at', lr.ended_at,
    'end_reason', lr.end_reason,
    'host_seen_at', lr.host_seen_at,
    'viewer_count', lr.viewer_count,
    'peak_viewers', lr.peak_viewers,
    'gift_coins', lr.gift_coins,
    'gift_count', lr.gift_count,
    'pk_battle_id', (
      select b.id
      from public.live_pk_battles b
      where b.id = lr.pk_battle_id
        and b.status = 'active'
    ),
    'cobroadcast_id', lr.cobroadcast_id,
    'cohost_id', case when co.status = 'active' then co.guest_id else null end,
    'cohost', case when co.status = 'active' then public.build_live_host(co.guest_id) else null end,
    'on_camera', case when co.status = 'active' then 2 else 1 end,
    'is_host', lr.host_id = (select auth.uid())
  )
  from public.live_rooms lr
  left join public.live_cobroadcasts co
    on co.id = lr.cobroadcast_id
   and co.status in ('invited', 'active')
  where lr.id = p_live_id;
$$;

select pg_notify('pgrst', 'reload schema');

commit;
