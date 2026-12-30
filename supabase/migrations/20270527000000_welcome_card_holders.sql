-- Hoş geldin kartı simgesi: kartı olan yeni üye, Keşfet pencerelerinde (kişi
-- kartı, Yeni üyeler, canlı yayın pencereleri) altın kart simgesiyle işaretlenir.
--
-- 1) welcome_call_card_holders(p_user_ids): verilen kullanıcı kimliklerinden
--    hangilerinin ŞU AN geçerli bir hoş geldin kartı olduğunu (kendisi arayan
--    olduğunda ilk dakikaların platform tarafından karşılanacağını) döner.
--    Yalnızca kimlik listesi döner; risk skoru, cihaz anahtarları gibi iç
--    bilgiler istemciye çıkmaz.
--    - Bayrak (calls.welcome_minutes) veya ayarlar kapalıysa boş döner.
--    - Önce ucuz ön eleme yapılır (hesap yaşı, hak tüketilmemiş, aktif hesap);
--      pahalı uygunluk denetimi (welcome_call_state) yalnızca bu az sayıdaki
--      aday için çalışır. En fazla 100 kimlik kabul edilir.
--    - İstemci bu RPC'yi pencere başına bir kez, kısa önbellekle çağırır.
--
-- Tablo/değişiklik yok; geri alma:
--   drop function public.welcome_call_card_holders(uuid[]);

begin;

create or replace function public.welcome_call_card_holders(p_user_ids uuid[])
returns uuid[]
language plpgsql
stable
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_cfg public.welcome_call_settings;
  v_candidates uuid[];
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_ids is null or cardinality(p_user_ids) = 0 then
    return '{}'::uuid[];
  end if;

  select * into v_cfg from public.welcome_call_settings where id = true;
  if v_cfg is null
     or not v_cfg.enabled
     or v_cfg.free_minutes <= 0
     or not public.feature_enabled('calls.welcome_minutes') then
    return '{}'::uuid[];
  end if;

  -- Ucuz ön eleme: yalnızca yaş penceresi içindeki, hakkı tüketilmemiş,
  -- aktif hesaplar pahalı uygunluk denetimine girer.
  select coalesce(array_agg(c.id), '{}'::uuid[])
    into v_candidates
    from (
      select distinct gi.id
        from unnest(p_user_ids[1:100]) as gi(id)
        join auth.users u on u.id = gi.id
        join public.profiles_private pp on pp.user_id = gi.id and pp.status = 'active'
        left join public.welcome_call_grants wg on wg.user_id = gi.id
       where gi.id is not null
         and u.created_at >= now() - make_interval(hours => v_cfg.max_account_age_hours)
         and coalesce(wg.status, '') <> 'consumed'
    ) c;

  if cardinality(v_candidates) = 0 then
    return '{}'::uuid[];
  end if;

  return coalesce((
    select array_agg(x.id)
      from unnest(v_candidates) as x(id)
     where coalesce((public.welcome_call_state(x.id, null) ->> 'eligible')::boolean, false)
  ), '{}'::uuid[]);
end $$;

comment on function public.welcome_call_card_holders(uuid[]) is
  'Verilen kimliklerden şu an geçerli hoş geldin (2 dk) kartı olanların listesi; pencere rozeti için.';

revoke execute on function public.welcome_call_card_holders(uuid[]) from public, anon;
grant execute on function public.welcome_call_card_holders(uuid[]) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270527000000', 'welcome_card_holders')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
