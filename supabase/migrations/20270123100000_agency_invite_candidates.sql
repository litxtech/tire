-- ---------------------------------------------------------------------------
-- Agency invite typeahead
--
-- Ajans ekibi ve içerik üreticisi davetlerinde, kullanıcı adı yazılırken
-- harf harf öneri döndürür. Yalnızca ajans yönetim rolleri çağırabilir.
--
-- Gizlilik kuralları (Discover / message_contacts ile aynı çizgi):
--   * Yalnızca aktif ve 18 yaşını doldurmuş hesaplar,
--   * Kendisi hariç,
--   * Engel ilişkisi olan kullanıcılar hariç,
--   * Görünürlüğünü kapatan (discoverable = false) kullanıcılar yalnızca
--     kullanıcı adı tam yazıldığında döner; aksi halde öneri listelenmez.
-- ---------------------------------------------------------------------------

create or replace function public.agency_invite_candidates(
  p_agency_id uuid,
  p_search text,
  p_limit integer default 8
)
returns table (
  user_id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  country_code text,
  already_team_member boolean,
  creator_status text,
  exclusive_elsewhere boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_q text := lower(trim(both '@' from btrim(coalesce(p_search, ''))));
  v_limit integer := least(greatest(coalesce(p_limit, 8), 1), 20);
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager']
  );
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if char_length(v_q) < 2 then
    return;
  end if;

  return query
  select
    p.id,
    p.username,
    p.first_name,
    p.last_name,
    p.avatar_url,
    p.country_code::text,
    exists (
      select 1
      from public.agency_members am
      where am.agency_id = p_agency_id
        and am.user_id = p.id
        and am.status in ('invited', 'active')
    ),
    (
      select cm.creator_status::text
      from public.agency_creator_memberships cm
      where cm.agency_id = p_agency_id
        and cm.creator_user_id = p.id
      order by cm.created_at desc
      limit 1
    ),
    exists (
      select 1
      from public.agency_creator_memberships cm2
      where cm2.creator_user_id = p.id
        and cm2.agency_id <> p_agency_id
        and cm2.creator_status = 'active'
        and cm2.exclusive
    )
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where p.id <> v_uid
    and pp.status = 'active'
    and pp.birth_date <= (current_date - interval '18 years')::date
    and (coalesce(p.discoverable, true) or p.username_lower = v_q)
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = v_uid and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = v_uid)
    )
    and (
      p.username_lower like '%' || v_q || '%'
      or lower(coalesce(p.first_name, '')) like '%' || v_q || '%'
      or lower(coalesce(p.last_name, '')) like '%' || v_q || '%'
    )
  order by
    case
      when p.username_lower = v_q then 0
      when p.username_lower like v_q || '%' then 1
      when lower(coalesce(p.first_name, '')) like v_q || '%' then 2
      when lower(coalesce(p.last_name, '')) like v_q || '%' then 3
      else 4
    end,
    p.username_lower
  limit v_limit;
end;
$$;

revoke all on function public.agency_invite_candidates(uuid, text, integer) from public;
grant execute on function public.agency_invite_candidates(uuid, text, integer) to authenticated;
