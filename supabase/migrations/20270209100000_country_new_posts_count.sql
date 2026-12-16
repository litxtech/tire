begin;

-- ---------------------------------------------------------------------------
-- Ülke galerileri "yeni gönderi" sayacı:
-- Kullanıcının son görüntüleme zamanından sonra ülke galerilerine eklenen,
-- kullanıcının görebileceği yeni gönderilerin sayısını döndürür. Kendi
-- gönderileri, engellenen kullanıcılar, kaldırılan ve pasif hesaplar sayılmaz.
-- ---------------------------------------------------------------------------

create index if not exists feed_posts_country_activity_idx
  on public.feed_posts (created_at desc)
  where status = 'visible' and country_code is not null;

create or replace function public.feed_country_new_count(
  p_since timestamptz default null
)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_since is null then
    return 0;
  end if;

  select count(*)::integer
    into v_count
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  join public.profiles_private pp
    on pp.user_id = p.user_id and pp.status = 'active'
  where p.status = 'visible'
    and p.country_code is not null
    and p.user_id <> v_uid
    and p.created_at > p_since
    and p.created_at <= now()
    and not public.feed_blocked(v_uid, p.user_id);

  return coalesce(v_count, 0);
end;
$$;

revoke all on function public.feed_country_new_count(timestamptz) from public, anon;
grant execute on function public.feed_country_new_count(timestamptz) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
