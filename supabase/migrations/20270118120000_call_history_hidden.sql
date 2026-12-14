begin;

-- Kullanıcı bazlı arama geçmişi gizleme. Çağrı kaydı silinmez; böylece karşı
-- tarafın geçmişi ve faturalama/denetim kayıtları etkilenmez. Gizleme yalnızca
-- ilgili kullanıcının kendi geçmişinde görünürlüğü kaldırır.
create table if not exists public.call_history_hidden (
  user_id uuid not null references auth.users (id) on delete cascade,
  call_id uuid not null references public.calls (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, call_id)
);

create index if not exists call_history_hidden_call_idx
  on public.call_history_hidden (call_id);

alter table public.call_history_hidden enable row level security;
revoke all on public.call_history_hidden from anon, authenticated;

-- Geçmiş listesi: katılımcısı olduğum ve gizlemediğim çağrılar.
create or replace function public.get_call_history(
  p_limit integer default 30,
  p_offset integer default 0
)
returns setof public.calls
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.*
  from public.calls c
  where (select auth.uid()) is not null
    and (
      c.caller_id = (select auth.uid())
      or c.callee_id = (select auth.uid())
    )
    and not exists (
      select 1
      from public.call_history_hidden h
      where h.call_id = c.id
        and h.user_id = (select auth.uid())
    )
  order by c.created_at desc
  limit greatest(coalesce(p_limit, 30), 1)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- Seçilen çağrıları yalnızca çağıran kullanıcının geçmişinden gizler.
-- Katılımcı olmadığı çağrı kimlikleri sessizce atlanır.
create or replace function public.hide_calls_from_history(p_call_ids uuid[])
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
  if p_call_ids is null then
    return;
  end if;

  insert into public.call_history_hidden (user_id, call_id)
  select v_uid, c.id
  from public.calls c
  where c.id = any (p_call_ids)
    and (c.caller_id = v_uid or c.callee_id = v_uid)
  on conflict (user_id, call_id) do nothing;
end;
$$;

revoke all on function public.get_call_history(integer, integer) from public, anon;
revoke all on function public.hide_calls_from_history(uuid[]) from public, anon;
grant execute on function public.get_call_history(integer, integer) to authenticated;
grant execute on function public.hide_calls_from_history(uuid[]) to authenticated;

commit;
