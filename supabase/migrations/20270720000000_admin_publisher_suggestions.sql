-- 20270720000000_admin_publisher_suggestions.sql
--
-- Sigo Yayıncıları > Yetkili moderatör ekle tam sayfa akışı için öneri listesi.
-- Yayıncı olmayan, askıda olmayan ve yönetici olmayan hesaplardan
-- earnings_ledger'da toplam net kazancı en yüksek olanları büyükten küçüğe
-- döndürür. İstemci listeyi yalnız arama kutusuna dokununca gösterir.

create or replace function public.admin_publisher_suggestions(p_limit integer default 12)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 12), 30));
  v_rows jsonb := '[]'::jsonb;
begin
  perform public.admin_require('publishers.manage');

  with earned as (
    select el.user_id,
           sum(greatest(el.net_coins, 0))::bigint as coins,
           coalesce(sum(greatest(el.net_minor, 0)), 0)::bigint as net_minor,
           count(*)::int as entries,
           max(el.created_at) as last_at
      from public.earnings_ledger el
     where el.entry_type <> 'reversal'
     group by el.user_id
    having sum(greatest(el.net_coins, 0)) > 0
  ),
  ranked as (
    select p.id as user_id,
           coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username) as name,
           p.username,
           nullif(btrim(coalesce(p.avatar_url, '')), '') as avatar_url,
           p.gender::text as gender,
           upper(left(nullif(p.country_code, ''), 2)) as country_code,
           c.name_tr as country,
           nullif(btrim(coalesce(p.public_id, '')), '') as public_id,
           e.coins,
           round(e.net_minor::numeric / 100, 2) as usd,
           e.entries,
           e.last_at,
           row_number() over (order by e.coins desc, e.last_at desc nulls last, p.id) as rank
      from earned e
      join public.profiles p on p.id = e.user_id
      left join public.profiles_private pp on pp.user_id = p.id
      left join public.countries c on c.code = p.country_code
     where not coalesce(p.is_publisher, false)
       and coalesce(pp.status::text, 'active') = 'active'
       and coalesce(pp.role::text, 'user') <> 'admin'
  )
  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'user_id', r.user_id,
               'name', r.name,
               'username', r.username,
               'avatar', r.avatar_url,
               'avatar_url', r.avatar_url,
               'gender', r.gender,
               'country', r.country,
               'country_code', r.country_code,
               'public_id', r.public_id,
               'coins', r.coins,
               'usd', r.usd,
               'entries', r.entries,
               'last_at', r.last_at,
               'rank', r.rank,
               'is_publisher', false
             )
             order by r.rank
           ),
           '[]'::jsonb
         )
    into v_rows
    from ranked r
   where r.rank <= v_limit;

  return jsonb_build_object('rows', v_rows);
end;
$$;

comment on function public.admin_publisher_suggestions(integer) is
  'Sigo Yayıncıları: yayıncı olmayan hesapları toplam kazanca göre azalan sırada önerir.';

revoke all on function public.admin_publisher_suggestions(integer) from public, anon;
grant execute on function public.admin_publisher_suggestions(integer) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270720000000', 'admin_publisher_suggestions')
on conflict (version) do update set name = excluded.name;
