-- Puanlama yetkisi sıkılaştırıldı: puanlama yalnızca cevaplanmış ve en az
-- 1 dakika (60 saniye) sürmüş bir görüşmeden sonra yapılır. "Daha önce
-- aramış olmak", cevapsız/reddedilmiş arama ya da yalnızca mesajlaşmış
-- olmak puanlama hakkı vermez. Süre ve yön sınırı yoktur; bir kez en az
-- 1 dakika süren cevaplanmış görüşme olmuşsa iki taraf da birbirini
-- puanlayabilir.
begin;

create or replace function public.user_rating_eligible(p_rater uuid, p_ratee uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select
    p_rater is not null
    and p_ratee is not null
    and p_rater <> p_ratee
    and exists (
      select 1
        from public.calls c
       where c.status = 'ended'
         and coalesce(c.duration_seconds, 0) >= 60
         and (
           (c.caller_id = p_rater and c.callee_id = p_ratee)
           or (c.caller_id = p_ratee and c.callee_id = p_rater)
         )
    );
$function$;

revoke all on function public.user_rating_eligible(uuid, uuid) from public, anon, authenticated;

commit;
