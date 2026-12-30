-- =============================================================================
-- 20270230470000_live_realtime_viewer_policy.sql
--
-- Canlı yayın Realtime satırları RLS nedeniyle elenmesin.
--
-- Sorun: `live_pk_battles` ve `live_cobroadcasts` üzerindeki SELECT politikaları
-- izleyici dalını `live_viewers` tablosuna doğrudan sorguyla yazıyordu. O tablo
-- istemciye tamamen kapalıdır (SELECT yetkisi yalnızca definer RPC'lerde).
-- Politika değerlendirmesi bu yüzden `permission denied for table live_viewers`
-- ile düşüyordu; Supabase Realtime da RLS denetimini geçemeyen INSERT/UPDATE
-- olaylarını istemciye hiç göndermiyordu. Sonuç: PK daveti karşı ekrana
-- düşmüyor, maç durumu iki tarafta da Realtime ile ilerlemiyordu.
--
-- Çözüm:
--   1) İzleyici kontrolü, `live_viewers`'ı owner yetkisiyle okuyan definer
--      yardımcı fonksiyona (`live_is_room_viewer`) taşınır; çağıranın kendi
--      oturumu (`auth.uid()`) dışında bilgi sızmaz.
--   2) İki tablonun SELECT politikası bu yardımcıyı kullanacak şekilde yenilenir.
--   3) REPLICA IDENTITY FULL açılır: Realtime UPDATE olaylarında eski satırın
--      tüm sütunlarıyla RLS denetlenebilsin (varsayılan kimlikte eski satır
--      yalnızca birincil anahtarı taşır, politika bu yüzden düşer).
--
-- Yeni fonksiyon adı canlıda yoktur; mevcut politikalar canlı tanımla aynı
-- kuralları taşır, yalnızca izleyici dalı değişir.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) İzleyici kontrolü (definer): oturumdaki kullanıcı bu odanın izleyicisi mi?
-- ---------------------------------------------------------------------------

create or replace function public.live_is_room_viewer(p_live_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_live_id is not null and exists (
    select 1
    from public.live_viewers lv
    where lv.user_id = (select auth.uid())
      and lv.live_room_id = p_live_id
  );
$$;

revoke all on function public.live_is_room_viewer(uuid) from public, anon;
grant execute on function public.live_is_room_viewer(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) PK eşleşmesi: yayıncılar ve odadaki izleyiciler görebilir
-- ---------------------------------------------------------------------------

drop policy if exists live_pk_battles_select_participants on public.live_pk_battles;
create policy live_pk_battles_select_participants
  on public.live_pk_battles for select to authenticated
  using (
    host_a = (select auth.uid())
    or host_b = (select auth.uid())
    or public.live_is_room_viewer(room_a)
    or public.live_is_room_viewer(room_b)
  );

-- ---------------------------------------------------------------------------
-- 3) Ortak yayın: taraflar ve odadaki izleyiciler görebilir
-- ---------------------------------------------------------------------------

drop policy if exists live_cobroadcasts_select_participants on public.live_cobroadcasts;
create policy live_cobroadcasts_select_participants
  on public.live_cobroadcasts for select to authenticated
  using (
    host_id = (select auth.uid())
    or guest_id = (select auth.uid())
    or public.live_is_room_viewer(live_room_id)
  );

-- ---------------------------------------------------------------------------
-- 4) Realtime UPDATE olaylarında eski satır da RLS ile denetlenebilsin
-- ---------------------------------------------------------------------------

alter table public.live_pk_battles replica identity full;
alter table public.live_cobroadcasts replica identity full;

select pg_notify('pgrst', 'reload schema');

commit;
