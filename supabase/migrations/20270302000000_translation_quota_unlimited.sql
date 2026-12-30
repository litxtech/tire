-- Sohbet çevirisi günlük kotası kaldırıldı.
--
-- Amaç: Yoğun sohbetlerde günlük 1000 çeviri sınırına takılıp çevirilerin
-- sessizce durmasını önlemek. Kullanım istatistiği (translation_usage) yine
-- günlük sayaç olarak tutulur; yalnızca üst sınır denetimi kaldırılır ve
-- fonksiyon her zaman izin döner.
--
-- Ayrıca minimal yetki: 20270301000000 migrasyonunda fonksiyonun authenticated
-- yürütme yetkisi yanlışlıkla kaldırılmıştı; worker bu fonksiyonu kullanıcı
-- oturumuyla çağırdığı için çeviri tamamen durmuştu. authenticated yetkisi
-- geri verilir (fonksiyon yalnızca çağıranın kendi sayacını işler), anon kapalı kalır.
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
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  insert into public.translation_usage (user_id, day, used)
  values (v_uid, v_day, 1)
  on conflict (user_id, day) do update
    set used = public.translation_usage.used + 1;

  return true;
end;
$$;

alter function public.consume_translation_quota() owner to postgres;
revoke all on function public.consume_translation_quota() from public, anon;
grant execute on function public.consume_translation_quota() to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270302000000', 'translation_quota_unlimited')
on conflict (version) do nothing;

commit;
