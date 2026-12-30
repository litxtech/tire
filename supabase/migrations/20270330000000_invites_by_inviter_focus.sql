-- 20270330000000_invites_by_inviter_focus.sql
-- Kullanıcı Davetleri davet eden odağı + Yönetim Merkezi davet eden avatarları.
--
-- 1) admin_user_invites_by_inviter: p_inviter_id eklendi. Verildiğinde yalnız o
--    davet edenin grubu (ve onun davetlileri) döner; toplamlar (totals),
--    total ve total_invitees o davet edene göre hesaplanır. Yanıta ayrıca
--    filtrelere uyan TÜM davet edenlerin özeti (inviters) eklenir; ekrandaki
--    avatar şeridi bu listeden beslenir.
-- 2) admin_inviter_avatars: Yönetim Merkezi için hafif özet; en çok davetli
--    getiren davet edenlerin avatar, ad, davetli/aktif sayısı ve paylaşım
--    bilgisini döner. invite.view izni gerekir.
--
-- Eski 7 parametreli sürüm cihazlara dağıtılmadığı için önce düşürülür.

begin;

drop function if exists public.admin_user_invites_by_inviter(text, text, text, date, date, integer, integer);

create function public.admin_user_invites_by_inviter(
  p_search text default null,
  p_state text default null,
  p_source text default null,
  p_from date default null,
  p_to date default null,
  p_limit integer default 10,
  p_offset integer default 0,
  p_inviter_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_focus text := nullif(btrim(coalesce(p_inviter_id::text, '')), '');
  v_chunk constant integer := 1000;
  v_first jsonb;
  v_chunk_result jsonb;
  v_rows jsonb := '[]'::jsonb;
  v_inviters jsonb := '[]'::jsonb;
  v_focus_inviters jsonb := '[]'::jsonb;
  v_total integer := 0;
  v_total_invitees integer := 0;
  v_totals jsonb := '{}'::jsonb;
  v_fetched integer := 0;
  v_next_offset integer := 0;
  v_groups jsonb := '[]'::jsonb;
begin
  perform public.admin_require('invite.view');

  -- İlk çağrı: tüm özetler, davet eden listesi ve ilk 1000 davetli.
  v_first := public.admin_user_invites_report(
    p_search, p_state, p_source, p_from, p_to, v_chunk, 0
  );
  v_inviters := coalesce(v_first->'inviters', '[]'::jsonb);
  v_rows := coalesce(v_first->'rows', '[]'::jsonb);
  v_fetched := jsonb_array_length(v_rows);

  -- 1000'den fazla davetli varsa grupların tam olması için kalan sayfaları topla.
  while v_fetched < coalesce((v_first->>'total')::integer, 0) loop
    v_next_offset := v_next_offset + v_chunk;
    v_chunk_result := public.admin_user_invites_report(
      p_search, p_state, p_source, p_from, p_to, v_chunk, v_next_offset
    );
    exit when coalesce(jsonb_array_length(coalesce(v_chunk_result->'rows', '[]'::jsonb)), 0) = 0;
    v_rows := v_rows || coalesce(v_chunk_result->'rows', '[]'::jsonb);
    v_fetched := jsonb_array_length(v_rows);
  end loop;

  -- Odak: tek davet eden seçiliyse liste (ve sayfalama) yalnız onun grubuna daralır.
  if v_focus is not null then
    select coalesce(jsonb_agg(t.elem order by t.ord), '[]'::jsonb)
    into v_focus_inviters
    from jsonb_array_elements(v_inviters) with ordinality as t(elem, ord)
    where t.elem->>'inviter_id' = v_focus;
  else
    v_focus_inviters := v_inviters;
  end if;

  v_total := jsonb_array_length(v_focus_inviters);
  v_total_invitees := coalesce((
    select sum(coalesce((t.elem->>'invited')::integer, 0))
    from jsonb_array_elements(v_focus_inviters) as t(elem)
  ), 0)::integer;

  -- Sayfadaki davet edenler (rapor sırası: en çok davetli önce) ve davetlileri.
  -- Davetliler, raporun sırasını (davet tarihi yeniden eskiye) korur.
  select coalesce(jsonb_agg(
    g.inviter || jsonb_build_object(
      'invitees',
      coalesce((
        select jsonb_agg(r.elem order by r.ord)
        from jsonb_array_elements(v_rows) with ordinality as r(elem, ord)
        where r.elem->'inviter'->>'id' = g.inviter->>'inviter_id'
      ), '[]'::jsonb)
    ) order by g.ord
  ), '[]'::jsonb)
  into v_groups
  from (
    select t.elem as inviter, t.ord
    from jsonb_array_elements(v_focus_inviters) with ordinality as t(elem, ord)
    where t.ord > v_offset and t.ord <= v_offset + v_limit
  ) g;

  -- Toplamlar: odak yoksa raporun toplamları; odak varsa yalnız o davet edenin
  -- davetlileri üzerinden aynı alanlarla yeniden hesaplanır.
  if v_focus is not null then
    select jsonb_build_object(
      'invites', count(*),
      'inviters', case when count(*) > 0 then 1 else 0 end,
      'active', count(*) filter (where x->>'account_state' = 'active'),
      'suspended', count(*) filter (where x->>'account_state' in ('restricted', 'suspended', 'closed')),
      'deleted', count(*) filter (where x->>'account_state' = 'deleted'),
      'with_coins', count(*) filter (
        where coalesce((x->>'coin_balance')::numeric, 0) > 0
           or coalesce((x->>'purchased_coins')::numeric, 0) > 0
           or coalesce((x->>'bonus_coins')::numeric, 0) > 0
           or coalesce((x->>'spent_coins')::numeric, 0) > 0
      ),
      'with_purchases', count(*) filter (where coalesce((x->>'paid_count')::integer, 0) > 0),
      'total_purchased_coins', coalesce(sum(coalesce((x->>'purchased_coins')::numeric, 0)), 0),
      'total_bonus_coins', coalesce(sum(coalesce((x->>'bonus_coins')::numeric, 0)), 0),
      'total_spent_coins', coalesce(sum(coalesce((x->>'spent_coins')::numeric, 0)), 0),
      'total_balance_coins', coalesce(sum(coalesce((x->>'coin_balance')::numeric, 0)), 0),
      'total_paid_coins', coalesce(sum(coalesce((x->>'paid_coins')::numeric, 0)), 0),
      'total_paid_amount_minor', coalesce(sum(coalesce((x->>'paid_amount_minor')::numeric, 0)), 0),
      'total_minutes', round(coalesce(sum(coalesce((x->>'app_minutes')::numeric, 0)), 0), 1),
      'total_sessions', coalesce(sum(coalesce((x->>'app_sessions')::numeric, 0)), 0),
      'total_active_days', coalesce(sum(coalesce((x->>'active_days')::numeric, 0)), 0),
      'total_messages', coalesce(sum(coalesce((x->>'messages_sent')::numeric, 0)), 0),
      'total_calls', coalesce(sum(coalesce((x->>'calls_ended')::numeric, 0)), 0),
      'total_call_minutes', round(coalesce(sum(coalesce((x->>'call_minutes')::numeric, 0)), 0), 1),
      'total_contacts', coalesce(sum(coalesce((x->>'contacts_count')::numeric, 0)), 0),
      'total_reward_coins', coalesce(sum(coalesce((x->>'reward_coins')::numeric, 0)), 0)
    )
    into v_totals
    from jsonb_array_elements(v_rows) x
    where x->'inviter'->>'id' = v_focus;
  else
    v_totals := coalesce(v_first->'totals', '{}'::jsonb);
  end if;

  return jsonb_build_object(
    'generated_at', coalesce(v_first->'generated_at', to_jsonb(now())),
    'timezone', coalesce(v_first->'timezone', to_jsonb('Europe/Istanbul'::text)),
    'filters', coalesce(v_first->'filters', '{}'::jsonb),
    'limit', v_limit,
    'offset', v_offset,
    'focus_inviter_id', v_focus,
    -- Odakta 1 (ya da 0), normalde filtrelere uyan davet eden sayısı.
    'total', v_total,
    'total_invitees', v_total_invitees,
    'totals', v_totals,
    -- Filtrelere uyan tüm davet edenlerin özeti (avatar şeridi için).
    'inviters', v_inviters,
    'groups', v_groups
  );
end;
$$;

revoke all on function public.admin_user_invites_by_inviter(text, text, text, date, date, integer, integer, uuid) from public, anon;
grant execute on function public.admin_user_invites_by_inviter(text, text, text, date, date, integer, integer, uuid) to authenticated;

comment on function public.admin_user_invites_by_inviter(text, text, text, date, date, integer, integer, uuid) is
  'Kullanıcı Davetleri gruplu rapor: davet kodu sahibine göre davetli listeleri; p_inviter_id ile tek davet edene odaklanır, inviters tüm davet eden özetlerini döner. invite.view izni gerekir.';

create or replace function public.admin_inviter_avatars(p_limit integer default 20)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  v_result jsonb;
begin
  perform public.admin_require('invite.view');

  with base as (
    select
      i.inviter_id,
      i.code,
      case
        when sd.user_id is not null or ad.user_id is not null or acd.user_id is not null or ip.id is null then 'deleted'
        else coalesce(pp.status::text, 'active')
      end as account_state
    from public.invites i
    left join public.profiles ip on ip.id = i.invitee_id
    left join public.profiles_private pp on pp.user_id = i.invitee_id
    left join public.self_deleted_users sd on sd.user_id = i.invitee_id
    left join public.admin_deleted_users ad on ad.user_id = i.invitee_id
    left join public.account_deletions acd on acd.user_id = i.invitee_id
  ),
  grouped as (
    select
      b.inviter_id,
      max(b.code) as code,
      count(*)::int as invited,
      count(*) filter (where b.account_state = 'active')::int as active,
      count(*) filter (where b.account_state in ('restricted', 'suspended', 'closed'))::int as suspended,
      count(*) filter (where b.account_state = 'deleted')::int as deleted
    from base b
    group by b.inviter_id
  ),
  share as (
    select
      e.user_id as inviter_id,
      count(*)::int as share_count,
      max(e.created_at) as last_shared_at
    from public.referral_share_events e
    where e.user_id in (select g.inviter_id from grouped g)
    group by e.user_id
  ),
  ranked as (
    select
      g.inviter_id,
      g.code,
      g.invited,
      g.active,
      g.suspended,
      g.deleted,
      coalesce(s.share_count, 0) as share_count,
      s.last_shared_at,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.public_id,
      p.country_code,
      uci.platform as platform,      case when coalesce(pprof.share_location, false) then pprof.location_label else null end as location_label,
      case
        when isd.user_id is not null or iad.user_id is not null or p.id is null then 'deleted'
        else coalesce(pprof.status::text, 'active')
      end as account_state,
      ic.created_at as code_created_at
    from grouped g
    left join share s on s.inviter_id = g.inviter_id
    left join public.profiles p on p.id = g.inviter_id
    left join public.profiles_private pprof on pprof.user_id = g.inviter_id
    left join public.self_deleted_users isd on isd.user_id = g.inviter_id
    left join public.admin_deleted_users iad on iad.user_id = g.inviter_id
    left join public.user_client_info uci on uci.user_id = g.inviter_id
    left join public.invite_codes ic on ic.user_id = g.inviter_id and ic.code = g.code
    order by g.invited desc, g.inviter_id
    limit v_limit
  )
  select jsonb_build_object(
    'generated_at', now(),
    'total_inviters', (select count(*)::int from grouped),
    'total_invitees', (select coalesce(sum(invited), 0)::int from grouped),
    'inviters', coalesce((
      select jsonb_agg(jsonb_build_object(
        'inviter_id', r.inviter_id,
        'username', r.username,
        'first_name', r.first_name,
        'last_name', r.last_name,
        'avatar_url', r.avatar_url,
        'public_id', r.public_id,
        'country_code', r.country_code,
        'platform', r.platform,
        'location_label', r.location_label,
        'account_state', r.account_state,
        'code', r.code,
        'code_created_at', r.code_created_at,
        'invited', r.invited,
        'active', r.active,
        'suspended', r.suspended,
        'deleted', r.deleted,
        'share_count', r.share_count,
        'last_shared_at', r.last_shared_at
      ) order by r.invited desc, r.inviter_id)
      from ranked r
    ), '[]'::jsonb)
  )
  into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_inviter_avatars(integer) from public, anon;
grant execute on function public.admin_inviter_avatars(integer) to authenticated;

comment on function public.admin_inviter_avatars(integer) is
  'Yönetim Merkezi davet eden avatarları: en çok davetli getiren kullanıcılar (avatar, ad, davetli/aktif sayısı, paylaşım). invite.view izni gerekir.';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270330000000', 'invites_by_inviter_focus')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
