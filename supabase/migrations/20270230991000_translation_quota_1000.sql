-- Günlük kullanıcı çeviri kotası 300'den 1000'e yükseltildi. Yoğun çeviri
-- kullanan hesaplar gün içinde sınıra takılıp çevirilerin sessizce durmasıyla
-- karşılaşmasın diye consume_translation_quota sınırı artırıldı. Yalnızca
-- satır güncelleme koşulu değişir; güvenlik definer ve yetkiler aynı kalır.
begin;

create or replace function public.consume_translation_quota()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_day date := current_date;
  v_ok boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  insert into public.translation_usage (user_id, day, used)
  values (v_uid, v_day, 1)
  on conflict (user_id, day) do update
    set used = public.translation_usage.used + 1
    where public.translation_usage.used < 1000
  returning true into v_ok;

  return coalesce(v_ok, false);
end;
$$;

revoke all on function public.consume_translation_quota() from public;
grant execute on function public.consume_translation_quota() to authenticated;

commit;
