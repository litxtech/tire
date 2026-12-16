begin;

-- ---------------------------------------------------------------------------
-- Ülke bazlı yeni gönderi sayıları:
-- * global_count: son genel görüntülemeden bu yana tüm ülke galerilerindeki
--   yeni gönderiler (başlıktaki dünya düğmesi rozeti).
-- * counts: her ülke için, o ülkenin kendi son görüntüleme zamanından
--   (yoksa ortak taban zamandan) sonra eklenen yeni gönderi sayısı.
-- Kendi gönderileri, engellenen kullanıcılar, kaldırılan ve pasif hesaplar
-- sayılmaz. Dönüş: { "global_count": N, "counts": { "TR": N, ... } }
-- ---------------------------------------------------------------------------

create or replace function public.feed_country_activity(
  p_global_since timestamptz default null,
  p_country_base timestamptz default null,
  p_overrides jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := now();
  v_base timestamptz := coalesce(p_country_base, p_global_since, v_now);
  v_overrides jsonb := '{}'::jsonb;
  v_key text;
  v_value text;
  v_ts timestamptz;
  v_global integer := 0;
  v_counts jsonb := '{}'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_overrides is not null and jsonb_typeof(p_overrides) = 'object' then
    for v_key, v_value in select key, value from jsonb_each_text(p_overrides)
    loop
      if v_key ~ '^[A-Z]{2}$' then
        begin
          v_ts := v_value::timestamptz;
          if v_ts is not null then
            v_overrides := v_overrides || jsonb_build_object(v_key, v_ts);
          end if;
        exception when others then
          null;
        end;
      end if;
    end loop;
  end if;

  if p_global_since is not null then
    select count(*)::integer
      into v_global
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where p.status = 'visible'
      and p.country_code is not null
      and p.user_id <> v_uid
      and p.created_at > p_global_since
      and p.created_at <= v_now
      and not public.feed_blocked(v_uid, p.user_id);
  end if;

  select coalesce(jsonb_object_agg(s.country_code, s.cnt), '{}'::jsonb)
    into v_counts
  from (
    select p.country_code, count(*)::integer as cnt
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where p.status = 'visible'
      and p.country_code is not null
      and p.user_id <> v_uid
      and p.created_at <= v_now
      and not public.feed_blocked(v_uid, p.user_id)
      and p.created_at > coalesce(
        (v_overrides ->> p.country_code)::timestamptz,
        v_base
      )
    group by p.country_code
  ) s;

  return jsonb_build_object(
    'global_count', coalesce(v_global, 0),
    'counts', v_counts
  );
end;
$$;

revoke all on function public.feed_country_activity(timestamptz, timestamptz, jsonb) from public, anon;
grant execute on function public.feed_country_activity(timestamptz, timestamptz, jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
