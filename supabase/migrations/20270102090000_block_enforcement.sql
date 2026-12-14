begin;

-- ---------------------------------------------------------------------------
-- Engelleme sıkılaştırması
--
-- Amaç: engellenen kullanıcı, kendisini engelleyen kişiye hiçbir yoldan
-- ulaşamasın ve onu görmesin. Denetimde üç eksik parça bulundu:
--   1) blocks satırı eklenince canlı çağrı, sohbet üyeliği ve kuyruktaki push
--      temizlenmiyordu; yalnızca arkadaşlık 'removed' yapılıyordu.
--   2) İstemcinin okuduğu engel sorgusu tek yönlüydü; "beni engelledi mi"
--      hiçbir yerde sorulmuyordu.
--   3) Profil, çağrı ve arkadaşlık RLS policy'leri engeli hiç dikkate
--      almıyordu (profiles_select_authenticated using (true)).
--
-- Tasarım kararı: erişim kontrolünün tek kaynağı üyelik/ilişki satırlarının
-- kendisidir. Engelleme anında engellenen tarafın conversation_participants
-- satırı silinir; mesajlaşmanın yedi SELECT policy'si, realtime aboneliği ve
-- on altı security-definer RPC'si (list_conversations, get_messages,
-- search_messages, toggle_message_reaction, delete_message …) yalnızca
-- "katılımcı mısın" dediği için hepsi tek hamlede kapanır. Katılım satırını
-- geri koyabilecek tek yol start_direct_conversation'dır; o da
-- messaging_assert_not_blocked ile iki yönlü kapalıdır. Bu yüzden policy
-- gövdelerine ek bir blok koşulu koymaya gerek yoktur.
--
-- Sohbet satırları silinmez: pair_key benzersiz olduğu için engel kaldırıldıktan
-- sonra start_direct_conversation aynı sohbeti bulur, katılım satırlarını
-- yeniden yazar ve geçmiş iki tarafa da döner.
-- ---------------------------------------------------------------------------

-- offline_calls migration'ı push_preferences.calls okuyor ama bu kolonu hiçbir
-- migration tanımıyor; canlıda eksikse zil push'u hiç kuyruğa giremez.
alter table public.push_preferences
  add column if not exists calls boolean not null default true;

-- ---------------------------------------------------------------------------
-- 1) İki yönlü engel durumu
-- ---------------------------------------------------------------------------

-- İstemcinin "engelledim / beni engelledi / ikisi birden" ayrımını tek
-- çağrıda görmesini sağlar. Predicate auth.uid() sabitlendiği için definer
-- olması başka bir ilişkinin sızmasına yol açmaz.
create or replace function public.my_block_state(p_target uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when p_target is null or p_target = (select auth.uid()) then 'none'
    when exists (
      select 1 from public.blocks b
      where b.blocker_id = (select auth.uid()) and b.blocked_id = p_target
    ) then
      case when exists (
        select 1 from public.blocks b
        where b.blocker_id = p_target and b.blocked_id = (select auth.uid())
      ) then 'both' else 'blocked' end
    when exists (
      select 1 from public.blocks b
      where b.blocker_id = p_target and b.blocked_id = (select auth.uid())
    ) then 'blocked_by'
    else 'none'
  end;
$$;

revoke all on function public.my_block_state(uuid) from public, anon;
grant execute on function public.my_block_state(uuid) to authenticated, service_role;

-- Sunucu tarafı kontrol: auth.uid()'e bağlı değil, iki kullanıcı çiftini
-- sorgular. Worker'ın LiveKit token, çağrı push'u ve ücretlendirme
-- adımları bu tek sonucu kullanır; istemci JWT'sine güvenilmez.
create or replace function public.pair_block_state(p_a uuid, p_b uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when p_a is null or p_b is null or p_a = p_b then 'none'
    when exists (select 1 from public.blocks b
                  where b.blocker_id = p_a and b.blocked_id = p_b)
     and exists (select 1 from public.blocks b
                  where b.blocker_id = p_b and b.blocked_id = p_a) then 'both'
    when exists (select 1 from public.blocks b
                  where b.blocker_id = p_a and b.blocked_id = p_b) then 'a_blocks_b'
    when exists (select 1 from public.blocks b
                  where b.blocker_id = p_b and b.blocked_id = p_a) then 'b_blocks_a'
    else 'none'
  end;
$$;

revoke all on function public.pair_block_state(uuid, uuid) from public, anon, authenticated;
grant execute on function public.pair_block_state(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 2) Engelleme anındaki koparma
-- ---------------------------------------------------------------------------

create or replace function public.blocks_sever_relationship()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_call record;
begin
  -- a) Canlı çağrıları bitir. Kabul edilmiş çağrıda end_call faturalamayı da
  --    kapattığı için doğrudan state güncellemesine tercih edilir; auth.uid()
  --    yoksa (servis/admin yazdığı engel) doğrudan kapatma devreye girer.
  for v_call in
    select c.id, c.status
      from public.calls c
     where c.status in ('ringing', 'accepted')
       and (
         (c.caller_id = new.blocker_id and c.callee_id = new.blocked_id)
         or (c.caller_id = new.blocked_id and c.callee_id = new.blocker_id)
       )
  loop
    if v_call.status = 'accepted' then
      begin
        perform public.end_call(v_call.id, 'connection_lost');
      exception when others then
        update public.calls
           set status = 'ended',
               end_reason = 'blocked',
               ended_at = coalesce(ended_at, now()),
               duration_seconds = coalesce(
                 duration_seconds,
                 greatest(
                   0,
                   floor(extract(epoch from (now() - coalesce(answered_at, created_at))))::int
                 )
               )
         where id = v_call.id
           and status = 'accepted';
      end;
      -- Etiket, çağrının güvenlik nedeniyle kapandığını göstersin.
      update public.calls
         set end_reason = 'blocked'
       where id = v_call.id
         and end_reason is distinct from 'blocked';
    else
      update public.calls
         set status = 'cancelled',
             end_reason = 'blocked',
             ended_at = coalesce(ended_at, now())
       where id = v_call.id
         and status = 'ringing';
    end if;
  end loop;

  -- b) Sohbete erişimi kes: engellenen tarafın, ortak sohbetlerindeki
  --    katılım satırı düşürülür. Engelleyen tarafın geçmişi görünür kalır.
  delete from public.conversation_participants cp
   where cp.user_id = new.blocked_id
     and exists (
       select 1 from public.conversation_participants x
        where x.conversation_id = cp.conversation_id
          and x.user_id = new.blocker_id
     );

  -- c) Kuyruktaki push'ları gönderilmeden düşür. cron yalnızca
  --    status in ('queued','sending') satırlarını okur.
  update public.push_queue pq
     set status = 'skipped',
         last_error = 'blocked'
   where pq.status in ('queued', 'sending')
     and (
       (
         pq.user_id = new.blocked_id
         and coalesce(
           nullif(pq.payload #>> '{data,caller_id}', ''),
           nullif(pq.payload #>> '{data,actor_id}', '')
         ) = new.blocker_id::text
       )
       or (
         pq.user_id = new.blocker_id
         and coalesce(
           nullif(pq.payload #>> '{data,caller_id}', ''),
           nullif(pq.payload #>> '{data,actor_id}', '')
         ) = new.blocked_id::text
       )
     );

  -- d) Karşılıklı eski bildirimleri kaldır (rozet ve liste dahil).
  delete from public.notifications n
   where (n.user_id = new.blocked_id and n.actor_id = new.blocker_id)
      or (n.user_id = new.blocker_id and n.actor_id = new.blocked_id);

  -- e) Profil görüntleme kayıtları: "seni görüntüledi" duvarını kaldırır.
  delete from public.profile_views pv
   where (pv.viewer_id = new.blocked_id and pv.viewed_id = new.blocker_id)
      or (pv.viewer_id = new.blocker_id and pv.viewed_id = new.blocked_id);

  return new;
end;
$$;

revoke all on function public.blocks_sever_relationship() from public, anon, authenticated;

drop trigger if exists blocks_relationship_sever on public.blocks;
create trigger blocks_relationship_sever
after insert on public.blocks
for each row execute function public.blocks_sever_relationship();

-- ---------------------------------------------------------------------------
-- 3) RLS: engeli olmayan ilişkileri görünmez kıl
-- ---------------------------------------------------------------------------

-- Kritik: blocks'un kendi SELECT policy'si (blocker_id = auth.uid() or
-- is_admin()) engellenen tarafa aleyhindeki satırı GÖSTERMEZ; bu bilinçli bir
-- ürün kararı ("engellendim mi" bilgisi sızmasın). Bu yüzden policy
-- gövdelerinde bloklara doğrudan alt-sorgu yazmak tam da korunmak istenen
-- kişi için boş döner ve sıkılaştırma sessizce etkisiz kalır (canlıda testle
-- doğrulandı). Çözüm: RLS'i atlayan ama auth.uid() ile sabitlenen, yani
-- yalnızca "bana engel var mı" sorusuna bakılan security-definer bir öncül.
create or replace function public.i_am_blocked_by(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.blocks b
    where b.blocker_id = p_owner
      and b.blocked_id = (select auth.uid())
  );
$$;

revoke all on function public.i_am_blocked_by(uuid) from public;
-- Policy ifadeleri çağıran rolle çalıştığı için execute yetkisi şart:
-- eksik olursa profiles okumaları "permission denied" ile komple kırılır.
grant execute on function public.i_am_blocked_by(uuid) to authenticated, service_role;

-- Profil satırı doğrudan PostgREST ile okunabiliyordu (using (true));
-- discover_users RPC'si filtrelense de GET /rest/v1/profiles?id=eq<uid>
-- engellenen tarafa çalışmaya devam ediyordu.
drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or public.is_admin()
    or not public.i_am_blocked_by(profiles.id)
  );

-- Çağrı satırı, karşı tarafın canlı durumunu ve oda adını veriyordu.
-- Yalnızca "karşı taraf beni engelledi" durumunda satır gizlenir; engelleyen
-- kendi geçmişini görmeye devam eder.
drop policy if exists calls_select_participants on public.calls;
create policy calls_select_participants
  on public.calls for select to authenticated
  using (
    (caller_id = (select auth.uid()) or callee_id = (select auth.uid()))
    and not public.i_am_blocked_by(caller_id)
    and not public.i_am_blocked_by(callee_id)
  );

-- Arkadaşlığın var olduğunu gösteren satır da engelden sonra kaybolur.
drop policy if exists friendships_select_own on public.friendships;
create policy friendships_select_own
  on public.friendships for select to authenticated
  using (
    (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()))
    and not public.i_am_blocked_by(requester_id)
    and not public.i_am_blocked_by(addressee_id)
  );

-- ---------------------------------------------------------------------------
-- 4) Doğrudan çağrılabilen RPC'lerdeki eksik kontrol
-- ---------------------------------------------------------------------------

-- feed_post_json, çağıranın viewer id'sini parametre olarak alıyor ve kendi
-- başına engeli hiç sorgulamıyordu; blok filtreleri yalnızca çağıran
-- RPC'lerde (feed_list, feed_post_get) vardı.
create or replace function public.feed_post_json(p_post_id uuid, p_viewer uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', p.id,
    'user_id', p.user_id,
    'username', pr.username,
    'avatar_url', pr.avatar_url,
    'caption', p.caption,
    'status', p.status,
    'report_count', p.report_count,
    'created_at', p.created_at,
    'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
    'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
    'liked_by_me', coalesce((
      select exists (
        select 1 from public.feed_likes l
        where l.post_id = p.id and l.user_id = p_viewer
      )
    ), false),
    'is_owner', p.user_id = p_viewer,
    'removal_reason', p.removal_reason,
    'media', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'kind', m.kind,
          'url', m.url,
          'thumb_url', m.thumb_url,
          'width', m.width,
          'height', m.height,
          'duration_ms', m.duration_ms,
          'position', m.position
        )
        order by m.position
      )
      from public.feed_media m
      where m.post_id = p.id
    ), '[]'::jsonb)
  )
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  where p.id = p_post_id
    -- Engelli çiftlerde gönderi nesnesi hiç üretilmez.
    and not public.feed_blocked(p.user_id, p_viewer);
$$;

revoke all on function public.feed_post_json(uuid, uuid) from public, anon;
grant execute on function public.feed_post_json(uuid, uuid) to authenticated, service_role;

-- Haftalık servet sıralaması güvenlik definer olduğu için profil RLS'inden
-- bağımsızdı; engelli kullanıcıların kimliğini listeliyordu.
create or replace function public.wealth_entries_visible(p_entries jsonb, p_viewer uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(t.e order by t.ord), '[]'::jsonb)
  from jsonb_array_elements(coalesce(p_entries, '[]'::jsonb)) with ordinality as t(e, ord)
  where p_viewer is null
    or (
      t.e ->> 'user_id' is null
      -- Anonimleştirilmiş arşiv girdileri (user_id yoksa) filtresiz geçer.
      or t.e ->> 'user_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      or not public.feed_blocked((t.e ->> 'user_id')::uuid, p_viewer)
    );
$$;

revoke all on function public.wealth_entries_visible(jsonb, uuid) from public, anon;
grant execute on function public.wealth_entries_visible(jsonb, uuid) to authenticated, service_role;

create or replace function public.get_wealth_leaderboard(p_week date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_current date := public.wealth_week_start(now());
  v_week date;
  v_uid uuid := (select auth.uid());
  v_archive public.weekly_wealth_archives;
  v_snapshot jsonb;
  v_me jsonb;
  v_enabled boolean;
  v_entries jsonb;
begin
  if p_week is null then
    v_week := v_current;
  else
    v_week := date_trunc('week', p_week)::date;
    if v_week > v_current then
      raise exception 'invalid_week';
    end if;
  end if;

  select enabled into v_enabled from public.wealth_settings where id = 1;

  if v_week = v_current then
    v_snapshot := public.wealth_snapshot(v_week, 100);
    if v_uid is not null then
      select e into v_me
      from jsonb_array_elements(coalesce(v_snapshot -> 'entries', '[]'::jsonb)) e
      where e ->> 'user_id' = v_uid::text;
      if v_me is null then
        v_me := public.wealth_my_rank(v_week, v_uid);
      end if;
    end if;

    v_entries := public.wealth_entries_visible(
      coalesce(v_snapshot -> 'entries', '[]'::jsonb), v_uid
    );

    return jsonb_build_object(
      'week_start', v_week,
      'week_end', v_week + 6,
      'is_current', true,
      'is_finalized', false,
      'participant_count', coalesce((v_snapshot ->> 'participant_count')::int, 0),
      'total_coins', coalesce((v_snapshot ->> 'total_coins')::bigint, 0),
      'entries', v_entries,
      'me', v_me,
      'settings_enabled', coalesce(v_enabled, true)
    );
  end if;

  select * into v_archive
  from public.weekly_wealth_archives a
  where a.week_start = v_week;

  if found then
    if v_uid is not null then
      select e into v_me
      from jsonb_array_elements(v_archive.entries) e
      where e ->> 'user_id' = v_uid::text;
    end if;

    v_entries := public.wealth_entries_visible(v_archive.entries, v_uid);

    return jsonb_build_object(
      'week_start', v_archive.week_start,
      'week_end', v_archive.week_start + 6,
      'is_current', false,
      'is_finalized', true,
      'participant_count', v_archive.participant_count,
      'total_coins', v_archive.total_coins,
      'entries', v_entries,
      'me', v_me,
      'settings_enabled', coalesce(v_enabled, true)
    );
  end if;

  -- Arşivi henüz oluşmamış geçmiş hafta: canlı hesapla.
  v_snapshot := public.wealth_snapshot(v_week, 100);
  if v_uid is not null then
    select e into v_me
    from jsonb_array_elements(coalesce(v_snapshot -> 'entries', '[]'::jsonb)) e
    where e ->> 'user_id' = v_uid::text;
    if v_me is null then
      v_me := public.wealth_my_rank(v_week, v_uid);
    end if;
  end if;

  v_entries := public.wealth_entries_visible(
    coalesce(v_snapshot -> 'entries', '[]'::jsonb), v_uid
  );

  return jsonb_build_object(
    'week_start', v_week,
    'week_end', v_week + 6,
    'is_current', false,
    'is_finalized', false,
    'participant_count', coalesce((v_snapshot ->> 'participant_count')::int, 0),
    'total_coins', coalesce((v_snapshot ->> 'total_coins')::bigint, 0),
    'entries', v_entries,
    'me', v_me,
    'settings_enabled', coalesce(v_enabled, true)
  );
end;
$$;

revoke all on function public.get_wealth_leaderboard(date) from public, anon;
grant execute on function public.get_wealth_leaderboard(date) to authenticated, service_role;

commit;
