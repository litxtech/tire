-- 20270521000000_feature_control_preview.sql
-- Belirli bir hesaba, genel anahtar KAPALI kalmak şartıyla özellik önizlemesi verir.
-- Yönetici hesabı görevler / davet ekranlarını test edebilsin diye kullanılır;
-- diğer kullanıcılar kapalı satırı görmeye devam eder.
--
-- Mekanizma: feature_controls üzerindeki SELECT politikası, önizleme kaydı
-- olan kullanıcıdan enabled=false satırını gizler. İstemci tabloyu doğrudan
-- okuduğu için (enabled=false gördüğü anahtarları kapatır) ek kod gerekmez.

create table if not exists public.feature_control_previews (
  feature_key text not null references public.feature_controls(feature_key) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (feature_key, user_id)
);

alter table public.feature_control_previews enable row level security;
revoke all on table public.feature_control_previews from public, anon, authenticated;

create or replace function public.feature_control_is_previewed(p_feature_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.feature_control_previews p
    where p.feature_key = p_feature_key
      and p.user_id = (select auth.uid())
  );
$$;

revoke all on function public.feature_control_is_previewed(text) from public;
grant execute on function public.feature_control_is_previewed(text) to anon, authenticated;

comment on function public.feature_control_is_previewed(text) is
  'Özellik anahtarı bu kullanıcı için önizlemede mi (feature_control_previews).';

drop policy if exists feature_controls_read on public.feature_controls;
create policy feature_controls_read on public.feature_controls
  for select
  to anon, authenticated
  using (enabled = true or not public.feature_control_is_previewed(feature_key));

-- Yönetici RPC: önizleme ekle / kaldır (features.manage yetkisi ile).
create or replace function public.admin_set_feature_preview(
  p_feature_key text,
  p_user_id uuid,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text := btrim(coalesce(p_feature_key, ''));
begin
  perform public.admin_require('features.manage');

  if not exists (select 1 from public.feature_controls fc where fc.feature_key = v_key) then
    raise exception 'unknown_feature_key' using errcode = '22023';
  end if;
  if p_user_id is null or not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'unknown_user' using errcode = '22023';
  end if;

  if coalesce(p_enabled, false) then
    insert into public.feature_control_previews (feature_key, user_id)
    values (v_key, p_user_id)
    on conflict (feature_key, user_id) do nothing;
  else
    delete from public.feature_control_previews
    where feature_key = v_key and user_id = p_user_id;
  end if;

  perform public.admin_log(
    'feature_preview.set',
    'feature_control_previews',
    v_key || ':' || p_user_id::text,
    null,
    jsonb_build_object('feature_key', v_key, 'user_id', p_user_id, 'enabled', coalesce(p_enabled, false)),
    null
  );

  return jsonb_build_object(
    'feature_key', v_key,
    'user_id', p_user_id,
    'enabled', coalesce(p_enabled, false)
  );
end;
$$;

revoke all on function public.admin_set_feature_preview(text, uuid, boolean) from public, anon;
grant execute on function public.admin_set_feature_preview(text, uuid, boolean) to authenticated;

create or replace function public.admin_list_feature_previews()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'feature_key', p.feature_key,
    'user_id', p.user_id,
    'created_at', p.created_at
  ) order by p.created_at desc), '[]'::jsonb)
  from public.feature_control_previews p
  where public.admin_has_permission('features.manage');
$$;

revoke all on function public.admin_list_feature_previews() from public, anon;
grant execute on function public.admin_list_feature_previews() to authenticated;

-- Yönetici hesaplarına (üç yönetici) görev + davet ekranları önizlemesi.
with keys(feature_key) as (
  values
    ('profile.invite'),
    ('invite.screen'),
    ('profile.tasks'),
    ('tasks.screen'),
    ('tasks.earn'),
    ('tasks.legacy'),
    ('tasks.invite')
), admins(user_id) as (
  values
    ('75e65104-52d6-45b5-800e-fbf30162a190'::uuid),
    ('7dda3da3-d8ed-4347-8bf8-f78b8fb783b0'::uuid),
    ('da277012-528d-4e0e-8e59-4b566de34b1f'::uuid)
)
insert into public.feature_control_previews (feature_key, user_id)
select k.feature_key, a.user_id
from keys k
join public.feature_controls fc on fc.feature_key = k.feature_key
cross join admins a
join auth.users u on u.id = a.user_id
on conflict (feature_key, user_id) do nothing;

notify pgrst, 'reload schema';
