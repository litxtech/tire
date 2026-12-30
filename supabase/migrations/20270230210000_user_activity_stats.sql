-- Kullanıcı aktivite istatistikleri: görüşme dakikası, paylaşılan hikâyeler ve
-- canlı yayın süreleri.
--
-- Aynı rakamlar üç yerde görünsün diye tek yerde hesaplanıyor:
--   * ajans başvuru kuyruğu (agency_join_requests)  -> sahip adayı değerlendirir
--   * ajans üretici listesi (agency_creator_memberships_list)
--   * kişinin kendi profili ("Hareketlerim")
--
-- Erişim sözleşmesi: `user_activity_snapshot` yalnızca başka SECURITY DEFINER
-- fonksiyonlarından çağrılır; authenticated'a EXECUTE verilmez. Böylece ajans
-- dışı biri rastgele bir kullanıcının hacmini isteyemez. Kendi verisi için
-- açık kapı `my_activity_stats()`tur; kimlik argümandan değil auth.uid()den
-- gelir, o yüzden başkasının id'siyle çağrılandırılamaz.
--
-- Tablolar (calls, stories, live_rooms) RLS ile kapalıdır; sahibi postgres olan
-- definer fonksiyonlar RLS'i baypas eder (hiçbir tabloda FORCE yok) ve bu
-- fonksiyonlar da o sahiplerle aynı şekilde tanımlanır.

begin;

-- ---------------------------------------------------------------------------
-- 1) Tek kaynak: kullanıcı başına aktivite anlık görüntüsü
-- ---------------------------------------------------------------------------

create or replace function public.user_activity_snapshot(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_calls jsonb;
  v_stories jsonb;
  v_live jsonb;
begin
  if p_user_id is null then
    return '{}'::jsonb;
  end if;

  -- Görüşmeler: "yaptığı" değil "aldığı" taraf, yani üreticinin çalıştığı süre.
  -- Dakika tam sayıya iner; ondalık gösterim istemcide zaten kaybedilir.
  select jsonb_build_object(
    'calls_30d', count(*) filter (where c.created_at >= now() - interval '30 days'),
    'minutes_30d', coalesce(
      (sum(c.duration_seconds) filter (where c.created_at >= now() - interval '30 days')) / 60, 0
    ),
    'calls_all', count(*),
    'minutes_all', coalesce(sum(c.duration_seconds) / 60, 0)
  )
  into v_calls
  from public.calls c
  where c.callee_id = p_user_id
    and c.status = 'ended';

  -- Hikâyeler: silinmiş olanlar hiç paylaşılmamış sayılır; süresi dolmuş ama
  -- yayımlanmış hikâye üretim geçmişinde durur (TikTok mantığı). `stories_active`
  -- şu an tray'de görünenleri verir.
  select jsonb_build_object(
    'stories_30d', count(*) filter (where s.created_at >= now() - interval '30 days'),
    'stories_all', count(*),
    'stories_active', count(*) filter (
      where s.status = 'visible' and s.expires_at > now()
    )
  )
  into v_stories
  from public.stories s
  where s.user_id = p_user_id
    and s.status <> 'deleted';

  -- Canlı yayın: süre = ended_at - started_at; yayındayken şu ana kadar.
  select jsonb_build_object(
    'lives_30d', count(*) filter (where lr.started_at >= now() - interval '30 days'),
    'live_minutes_30d', coalesce(
      (sum(extract(epoch from (coalesce(lr.ended_at, now()) - lr.started_at)))
         filter (where lr.started_at >= now() - interval '30 days')) / 60, 0
    )::bigint,
    'lives_all', count(*),
    'live_minutes_all', coalesce(
      sum(extract(epoch from (coalesce(lr.ended_at, now()) - lr.started_at))) / 60, 0
    )::bigint,
    'live_peak_viewers', coalesce(max(lr.peak_viewers), 0)
  )
  into v_live
  from public.live_rooms lr
  where lr.host_id = p_user_id;

  return v_calls || v_stories || v_live;
end;
$$;

revoke all on function public.user_activity_snapshot(uuid) from public, anon, authenticated;

comment on function public.user_activity_snapshot(uuid) is
  'Kullanıcının görüşme dakikası, hikâye sayısı ve canlı yayın süreleri; yalnızca SECURITY DEFINER fonksiyonlarından çağrılır.';

-- ---------------------------------------------------------------------------
-- 2) Kişinin kendi özeti ("Hareketlerim")
-- ---------------------------------------------------------------------------

create or replace function public.my_activity_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('calls_30d', 0, 'minutes_30d', 0, 'stories_all', 0, 'lives_all', 0);
  end if;

  select public.user_activity_snapshot(v_uid) || jsonb_build_object(
    'user_id', v_uid,
    -- Karşı tarafı aradığı görüşmeler: profil kendi harcama tarafını da gösterir.
    'calls_made_30d', coalesce((
      select count(*) from public.calls c
       where c.caller_id = v_uid and c.status = 'ended'
         and c.created_at >= now() - interval '30 days'
    ), 0),
    'minutes_made_30d', coalesce((
      select sum(c.duration_seconds) / 60 from public.calls c
       where c.caller_id = v_uid and c.status = 'ended'
         and c.created_at >= now() - interval '30 days'
    ), 0)
  )
  into v;
  return coalesce(v, '{}'::jsonb);
end;
$$;

revoke all on function public.my_activity_stats() from public, anon;
grant execute on function public.my_activity_stats() to authenticated;

comment on function public.my_activity_stats() is
  'Profildeki "Hareketlerim" alanı: kendi görüşme dakikası, hikâye ve canlı yayın süreleri.';

-- ---------------------------------------------------------------------------
-- 3) Ajans başvuru kuyruğu: adayın hacmi tek dokunuşta görünsün
-- ---------------------------------------------------------------------------
-- Canlıdaki tanım korunur; dakikalar artık ortak kaynaktan (duration_seconds)
-- gelir, böylece başvuru ile üretici listesi aynı sayıyı söyler.

create or replace function public.agency_join_requests(
  p_agency_id uuid,
  p_status text default 'pending',
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_status text := case
    when coalesce(p_status, 'pending') in ('pending', 'approved', 'rejected', 'cancelled')
    then coalesce(p_status, 'pending') else 'pending' end;
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_rows jsonb;
  v_total integer;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager']);

  select count(*)::int into v_total
    from public.agency_join_requests jr
   where jr.agency_id = p_agency_id and jr.status = v_status;

  select coalesce(jsonb_agg(jsonb_build_object(
           'request_id', s.id,
           'user_id', s.user_id,
           'username', s.username,
           'display_name', s.first_name,
           'avatar_url', s.avatar_url,
           'country_code', s.country_code,
           'price_per_minute', s.price_per_minute,
           'is_online', s.is_online,
           'minutes_30d', coalesce((s.snap->>'minutes_30d')::bigint, 0),
           'minutes_all', coalesce((s.snap->>'minutes_all')::bigint, 0),
           'calls_30d', coalesce((s.snap->>'calls_30d')::int, 0),
           'stories_30d', coalesce((s.snap->>'stories_30d')::int, 0),
           'stories_all', coalesce((s.snap->>'stories_all')::int, 0),
           'lives_30d', coalesce((s.snap->>'lives_30d')::int, 0),
           'live_minutes_30d', coalesce((s.snap->>'live_minutes_30d')::bigint, 0),
           'live_minutes_all', coalesce((s.snap->>'live_minutes_all')::bigint, 0),
           'live_peak_viewers', coalesce((s.snap->>'live_peak_viewers')::int, 0),
           'status', s.status,
           'message', s.message,
           'created_at', to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
           'decided_at', to_char(s.decided_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
           'membership_id', s.membership_id
         ) order by s.created_at desc), '[]'::jsonb)
    into v_rows
    from (
      select jr.id, jr.user_id, jr.status, jr.message, jr.created_at, jr.decided_at,
             jr.membership_id, p.username, p.first_name, p.avatar_url, p.country_code,
             p.price_per_minute,
             coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
             public.user_activity_snapshot(p.id) as snap
        from public.agency_join_requests jr
        join public.profiles p on p.id = jr.user_id
        left join public.user_presence up on up.user_id = p.id
       where jr.agency_id = p_agency_id
         and jr.status = v_status
       order by jr.created_at desc
       limit v_limit offset v_offset
    ) s;

  return jsonb_build_object(
    'agency_id', p_agency_id,
    'status', v_status,
    'rows', v_rows,
    'total', coalesce(v_total, 0),
    'pending_count', (
      select count(*)::int from public.agency_join_requests jr
       where jr.agency_id = p_agency_id and jr.status = 'pending'
    ),
    'can_review', v_member.agency_role::text in ('owner', 'admin', 'manager')
  );
end;
$$;

revoke all on function public.agency_join_requests(uuid, text, integer, integer) from public, anon;
grant execute on function public.agency_join_requests(uuid, text, integer, integer) to authenticated;

comment on function public.agency_join_requests(uuid, text, integer, integer) is
  'Ajans tarafının başvuru listesi; yalnızca sahip/yönetici/müdür üyeler erişir ve her satır adayın görüşme/hikâye/canlı yayın hacmini taşır.';

-- ---------------------------------------------------------------------------
-- 4) Ajans üretici listesi: hikâye ve canlı yayın sütunları eklenir
-- ---------------------------------------------------------------------------
-- Görüşme ve hediye rakamlı membership tarihine göre sınırlı kaldığı için
-- olduğu gibi korunur; eksik olan iki boyut (hikâye, canlı yayın) eklenir.

create or replace function public.agency_creator_memberships_list(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_rows jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'membership_id', cm.id,
    'creator_user_id', cm.creator_user_id,
    'username', p.username,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'creator_status', cm.creator_status,
    'contract_status', cm.contract_status,
    'exclusive', cm.exclusive,
    'commission_plan', public.agency_public_plan(cp),
    'effective_plan', public.agency_public_plan(
      public.agency_resolve_plan(cm.agency_id, null, cm.id, 'creator_revenue', null)
    ),
    'start_date', cm.start_date,
    'end_date', cm.end_date,
    'accepted_at', cm.accepted_at,
    'created_at', cm.created_at,
    'revenue_30d_usd_minor', coalesce((
      select sum(el.net_minor) from public.earnings_ledger el
      where el.user_id = cm.creator_user_id
        and el.created_at >= now() - interval '30 days'
        and el.created_at::date >= cm.start_date
        and (cm.end_date is null or el.created_at::date <= cm.end_date)
        and el.status in ('pending', 'available', 'paid')
    ), 0),
    'agency_commission_30d_minor', coalesce((
      select sum(l.commission_amount_minor) from public.agency_commission_ledger l
      where l.creator_user_id = cm.creator_user_id
        and l.agency_id = cm.agency_id
        and l.created_at >= now() - interval '30 days'
        and l.ledger_status <> 'rejected'
    ), 0),
    'commission_currency', (select l.currency_code from public.agency_commission_ledger l
      where l.creator_user_id = cm.creator_user_id and l.agency_id = cm.agency_id
      order by l.created_at desc limit 1),
    'gifts_30d_count', coalesce((
      select count(*) from public.gift_transactions g
      where g.recipient_id = cm.creator_user_id
        and g.status = 'sent'
        and g.created_at >= now() - interval '30 days'
        and g.created_at::date >= cm.start_date
        and (cm.end_date is null or g.created_at::date <= cm.end_date)
    ), 0),
    'gifts_30d_coins', coalesce((
      select sum(g.total_coins) from public.gift_transactions g
      where g.recipient_id = cm.creator_user_id
        and g.status = 'sent'
        and g.created_at >= now() - interval '30 days'
        and g.created_at::date >= cm.start_date
        and (cm.end_date is null or g.created_at::date <= cm.end_date)
    ), 0),
    'calls_30d', coalesce((
      select count(*) from public.calls c
      where c.callee_id = cm.creator_user_id
        and c.status = 'ended'
        and c.created_at >= now() - interval '30 days'
        and c.created_at::date >= cm.start_date
        and (cm.end_date is null or c.created_at::date <= cm.end_date)
    ), 0),
    'minutes_30d', coalesce((
      select sum(c.duration_seconds) / 60 from public.calls c
      where c.callee_id = cm.creator_user_id
        and c.status = 'ended'
        and c.created_at >= now() - interval '30 days'
        and c.created_at::date >= cm.start_date
        and (cm.end_date is null or c.created_at::date <= cm.end_date)
    ), 0),
    'stories_30d', coalesce((sn->>'stories_30d')::int, 0),
    'stories_all', coalesce((sn->>'stories_all')::int, 0),
    'lives_30d', coalesce((sn->>'lives_30d')::int, 0),
    'live_minutes_30d', coalesce((sn->>'live_minutes_30d')::bigint, 0),
    'live_minutes_all', coalesce((sn->>'live_minutes_all')::bigint, 0),
    'live_peak_viewers', coalesce((sn->>'live_peak_viewers')::int, 0),
    'last_active_at', (select up.last_seen_at from public.user_presence up where up.user_id = cm.creator_user_id)
  ) order by cm.created_at desc), '[]'::jsonb)
  into v_rows
  from public.agency_creator_memberships cm
  join public.profiles p on p.id = cm.creator_user_id
  left join public.commission_plans cp on cp.id = cm.commission_plan_id
  cross join lateral (select public.user_activity_snapshot(cm.creator_user_id) as sn) act;

  return v_rows;
end;
$$;

revoke all on function public.agency_creator_memberships_list(uuid) from public, anon;
grant execute on function public.agency_creator_memberships_list(uuid) to authenticated;

comment on function public.agency_creator_memberships_list(uuid) is
  'Ajansın üretici listesi; kazanç kırılımına ek olarak hikâye ve canlı yayın hacmini de taşır.';

commit;
