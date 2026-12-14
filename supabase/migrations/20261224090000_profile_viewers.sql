begin;

-- Profilini görüntüleyenler: en son görüntüleme zamanına göre tekilleştirilmiş liste.
-- profile_views tablosuna istemci erişimi kapalıdır; liste yalnızca bu RPC ile okunur.
create or replace function public.profile_viewers(p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  return jsonb_build_object(
    'items',
    coalesce((
      select jsonb_agg(item order by viewed_at desc)
      from (
        select
          jsonb_build_object(
            'user_id', p.id,
            'username', p.username,
            'avatar_url', p.avatar_url,
            'viewed_at', max(pv.created_at)
          ) as item,
          max(pv.created_at) as viewed_at
        from public.profile_views pv
        join public.profiles p on p.id = pv.viewer_id
        join public.profiles_private pp on pp.user_id = pv.viewer_id
        where pv.viewed_id = v_uid
          and pp.status = 'active'
          and pp.onboarding_completed
          and not exists (
            select 1 from public.blocks b
            where (b.blocker_id = v_uid and b.blocked_id = pv.viewer_id)
               or (b.blocker_id = pv.viewer_id and b.blocked_id = v_uid)
          )
        group by p.id, p.username, p.avatar_url
        order by max(pv.created_at) desc
        limit v_limit
      ) s
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.profile_viewers(integer) from public;
revoke all on function public.profile_viewers(integer) from anon;
grant execute on function public.profile_viewers(integer) to authenticated;

commit;
