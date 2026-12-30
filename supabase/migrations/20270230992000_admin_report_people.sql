-- Şikayet ekranı için toplu kişi kartı: şikayet eden / şikayet edilen
-- hesapların avatarı, görünen adı, ülkesi ve hesap durumu tek çağrıda döner
-- (sayfadaki 25 şikayet için kullanıcı başına ayrı RPC atılmaz).
--
-- Yeni bir fonksiyondur; mevcut admin_list_reports / admin_get_report
-- tanımlarına dokunulmaz (canlı tanımla çakışma riski yoktur). Yalnızca
-- reports.view yetkisiyle çalışır. Silinmiş hesaplarda arşiv kimliği
-- (deleted_user_identity) kullanılır; e-posta gibi hassas alanlar dönmez.

create or replace function public.admin_report_people(p_user_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_rows jsonb := '[]'::jsonb;
begin
  perform public.admin_require('reports.view');

  with requested as (
    select distinct t.uid as user_id
      from unnest(coalesce(p_user_ids, '{}'::uuid[])) as t(uid)
     where t.uid is not null
     limit 200
  ),
  base as (
    select r.user_id,
           p.username as prof_username,
           nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '') as prof_display_name,
           nullif(btrim(coalesce(p.avatar_url, '')), '') as prof_avatar_url,
           p.avatar_character as prof_avatar_character,
           upper(left(nullif(coalesce(p.country_code, ''), ''), 2)) as prof_country_code,
           coalesce(p.identity_verified, false) as prof_identity_verified,
           coalesce(p.is_publisher, false) as prof_is_publisher,
           coalesce(pp.status::text, '') as account_status,
           coalesce(au.banned_until is not null and au.banned_until > now(), false) as banned,
           d.del as del
      from requested r
      left join public.profiles p on p.id = r.user_id
      left join public.profiles_private pp on pp.user_id = r.user_id
      left join auth.users au on au.id = r.user_id
      left join lateral public.deleted_user_identity(r.user_id) as d(del) on true
  ),
  shaped as (
    select b.user_id,
           b.prof_display_name,
           b.prof_avatar_url,
           b.prof_avatar_character,
           b.prof_country_code,
           b.prof_identity_verified,
           b.prof_is_publisher,
           b.account_status,
           b.banned,
           b.del,
           (b.del -> 'deletion') is not null as archived,
           (b.prof_username is null or left(b.prof_username, 8) = 'deleted_') as tombstone,
           case when b.prof_username is not null and left(b.prof_username, 8) <> 'deleted_'
                then b.prof_username end as live_username
      from base b
  )
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'user_id', s.user_id,
             'username', coalesce(
               s.live_username,
               nullif(btrim(coalesce(s.del -> 'identity' ->> 'username', '')), '')
             ),
             'display_name', coalesce(
               s.prof_display_name,
               nullif(btrim(coalesce(s.del -> 'identity' ->> 'display_name', '')), '')
             ),
             'avatar_url', coalesce(
               s.prof_avatar_url,
               nullif(btrim(coalesce(s.del -> 'identity' ->> 'avatar_url', '')), '')
             ),
             'avatar_character', s.prof_avatar_character,
             'country_code', coalesce(
               s.prof_country_code,
               upper(left(nullif(coalesce(s.del -> 'identity' ->> 'country_code', ''), ''), 2))
             ),
             'account_status', nullif(s.account_status, ''),
             'account_status_label', public.admin_account_status_label(s.account_status),
             'deleted', s.archived or s.tombstone or s.account_status = 'closed',
             'banned', s.banned,
             'identity_verified', s.prof_identity_verified,
             'is_publisher', s.prof_is_publisher
           )
           order by s.user_id
         ), '[]'::jsonb)
    into v_rows
    from shaped s;

  return jsonb_build_object('people', v_rows);
end;
$$;

comment on function public.admin_report_people(uuid[]) is
  'Şikayet listesi/detayı için toplu kişi kartı: avatar, görünen ad, ülke, hesap durumu.';

alter function public.admin_report_people(uuid[]) owner to postgres;
revoke all on function public.admin_report_people(uuid[]) from public, anon;
grant execute on function public.admin_report_people(uuid[]) to authenticated, service_role;
