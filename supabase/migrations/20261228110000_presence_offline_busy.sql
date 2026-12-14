begin;

-- Anında çevrimdışı: uygulama arka plana geçince çağrılır. Mevcut tüm
-- "last_seen_at > now() - interval" yüklemleri 3 dakikalık geri tarihlemede
-- anında false döner; ayrı bir active kolonu/fonksiyon değişikliği gerekmez.
create or replace function public.mark_presence_offline()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  update public.user_presence
  set last_seen_at = least(last_seen_at, now() - interval '3 minutes')
  where user_id = v_uid;
end;
$$;

revoke all on function public.mark_presence_offline() from public;
grant execute on function public.mark_presence_offline() to authenticated;

-- Görüşme durumu: bir kullanıcı başkasıyla kabul edilmiş bir görüşmede mi?
-- Engel ilişkisi olan kullanıcılar için satır döndürülmez.
create or replace function public.get_users_presence(p_user_ids uuid[])
returns table (user_id uuid, in_call boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  ids as (
    select distinct t.user_id
    from unnest((coalesce(p_user_ids, '{}'::uuid[]))[1:100]) as t(user_id)
  )
  select
    i.user_id,
    exists (
      select 1
      from public.calls c
      where c.status = 'accepted'
        and (c.caller_id = i.user_id or c.callee_id = i.user_id)
        and (case when c.caller_id = i.user_id then c.callee_id else c.caller_id end)
            <> (select uid from viewer)
    ) as in_call
  from ids i
  where (select uid from viewer) is not null
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = (select uid from viewer) and b.blocked_id = i.user_id)
         or (b.blocker_id = i.user_id and b.blocked_id = (select uid from viewer))
    );
$$;

revoke all on function public.get_users_presence(uuid[]) from public;
grant execute on function public.get_users_presence(uuid[]) to authenticated;

commit;
