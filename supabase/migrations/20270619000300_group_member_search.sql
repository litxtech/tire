-- ===========================================================================
-- BİREYSEL GRUP ÜYE ARAMASI (TÜM AKTİF HESAPLAR)
--
-- Yeni bireysel grup kurarken üye seçimi daha önce Keşfet araması
-- (`search_suggestions` -> `discover_users_page`) üzerinden yapılıyordu; bu
-- arama karşı cinsiyet görünürlüğü, discoverable, fiyat ve yaş doğrulama
-- kapıları uyguladığı için aynı cinsiyetteki veya Keşfet'te görünmeyen aktif
-- hesaplar sonuçlarda çıkmıyordu. Bireysel gruplarda üye araması cinsiyet,
-- keşfedilebilirlik, fiyat veya yaş kapısı olmadan yalnızca hesabı aktif ve
-- silinmemiş (profiles satırı mevcut, profiles_private.status = 'active')
-- kullanıcıları döndürür. Kendisi ve resmi Sigo hesabı hariç tutulur.
--
-- Mevcut odalara üye eklerken kullanılan `group_search_users` zaten serbest
-- (ajans dışı) odalarda bu kurallarla çalışır; bu yeni RPC yalnızca henüz
-- oda yokken (grup oluşturma) aynı şeffaf aramayı sağlar. Yorumlarda `@`
-- etiketleme önerileri de tek harften itibaren aynı aramayı kullanır.
-- ===========================================================================

begin;

create or replace function public.group_member_search(
  p_query text default null,
  p_limit integer default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  -- Baştaki @ işaretini kullanıcı adı aramasında kaldır.
  v_q := nullif(btrim(ltrim(v_q, '@')), '');

  if v_q is null or char_length(v_q) < 1 then
    return jsonb_build_object('users', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'users', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', u.id,
        'username', u.username,
        'first_name', u.first_name,
        'last_name', u.last_name,
        'avatar_url', u.avatar_url,
        'country_code', u.country_code,
        'identity_verified', u.identity_verified
      ) order by u.rank, u.username)
      from (
        select
          pr.id,
          pr.username,
          pr.first_name,
          pr.last_name,
          pr.avatar_url,
          pr.country_code,
          coalesce(pr.identity_verified, false) as identity_verified,
          case
            when lower(pr.username) = lower(v_q) then 0
            when lower(pr.username) like lower(v_q) || '%' then 1
            else 2
          end as rank
        from public.profiles pr
        join public.profiles_private pp on pp.user_id = pr.id
        where pp.status = 'active'
          and pr.id <> v_uid
          and pr.id is distinct from public.official_account_user('sigo')
          and (
            coalesce(pr.username, '') ilike '%' || v_q || '%'
            or btrim(concat_ws(' ', pr.first_name, pr.last_name)) ilike '%' || v_q || '%'
          )
        order by rank asc, pr.username
        limit v_limit
      ) u
    ), '[]'::jsonb)
  );
end;
$function$;

revoke all on function public.group_member_search(text, integer) from public, anon;
grant execute on function public.group_member_search(text, integer) to authenticated, service_role;

select pg_notify('pgrst', 'reload schema');

commit;
