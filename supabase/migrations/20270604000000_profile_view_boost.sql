-- 20270604000000_profile_view_boost.sql
-- Profil önizleme kartındaki "kaç kişi görüntüledi" sayacına BİR KERELİK,
-- orantılı ve hesap yaşına göre ölçeklenen görüntülenme artışı.
--
--   * profile_view_bonus : hesap başına SABİT ek (bonus). Bu göçte bir kez
--     doldurulur; sonradan gelen gerçek görüntüleyenler sayıya 1 olarak eklenir.
--   * Bonus = round(gerçek_tekil_görüntüleyen * 0.5 * ramp)
--     ramp   = least(1, hesap_yaşı_gün / 7)
--     Yeni kayıtlı hesap (yaşı 7 günden küçük) neredeyse hiç/dokunulmaz artış
--     alır; 7 günü dolmuş hesaplar en fazla %50 ek alır. Bonus 0 çıkan hesaba
--     satır yazılmaz (sayı doğal kalır).
--   * Bu göçten SONRA açılan hesapların bonusu olmaz: sayıları doğal kalır.
--   * get_profile_view_stats aynı imzayla gerçek sayı + bonus döner; eski
--     (canlıdaki) uygulama build'i de anında bu sayıyı görür.
--
-- Kaldırmak için: drop table public.profile_view_bonus; ve
-- get_profile_view_stats'ı eski gövdesiyle (20270601000000) geri yaz.
begin;

create table if not exists public.profile_view_bonus (
  user_id uuid primary key,
  bonus integer not null check (bonus > 0),
  created_at timestamptz not null default now()
);

comment on table public.profile_view_bonus is
  'Bir kerelik profil görüntülenme bonusu; yalnızca get_profile_view_stats (security definer) okur';

alter table public.profile_view_bonus enable row level security;
revoke all on table public.profile_view_bonus from public, anon, authenticated;

insert into public.profile_view_bonus (user_id, bonus)
select viewed_id, bonus
from (
  select
    v.viewed_id,
    round(
      v.c::numeric * 0.5 *
      least(
        1.0::numeric,
        greatest(0::numeric, extract(epoch from (now() - p.created_at))::numeric / 604800.0)
      )
    )::int as bonus
  from (
    select viewed_id, count(distinct viewer_id)::int as c
    from public.profile_views
    group by viewed_id
  ) v
  join public.profiles p on p.id = v.viewed_id
  where p.created_at is not null
) calc
where bonus > 0
on conflict (user_id) do nothing;

create or replace function public.get_profile_view_stats(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'viewer_count', (
      coalesce((
        select count(distinct viewer_id)
        from public.profile_views
        where viewed_id = p_user_id
      ), 0)
      + coalesce((
        select bonus
        from public.profile_view_bonus
        where user_id = p_user_id
      ), 0)
    )::integer
  );
$$;

revoke all on function public.get_profile_view_stats(uuid) from public, anon;
grant execute on function public.get_profile_view_stats(uuid) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270604000000', 'profile_view_boost')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
