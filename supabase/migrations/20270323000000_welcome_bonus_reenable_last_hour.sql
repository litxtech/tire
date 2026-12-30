-- Hoş geldin bonusu (yeni kayıtlara 60 bonus coin) tekrar açılıyor.
-- Özellik 2026-12-27 20:36 UTC'den beri kapalıydı; bu yüzden son bir saatte
-- (2026-12-28 16:35 UTC sonrası) kayıt olup bonusu alamayan uygun hesaplara
-- 60 bonus coin geriye dönük yüklenir. Ajans kimliği, ajans bireysel alt hesabı
-- ve silinmiş hesaplar hariçtir; credit_welcome_bonus aynı kapıları ve
-- idempotent (welcome_bonus:<user_id>) defter anahtarını uygular.
begin;

do $$
declare
  v_admin constant uuid := '75e65104-52d6-45b5-800e-fbf30162a190';
  v_granted integer := 0;
  v_rec record;
begin
  -- Bayrağı yönetim panelindekiyle aynı yoldan aç (denetim kaydı düşer).
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text,
    true
  );
  perform public.admin_set_feature_control('rewards.welcome_bonus', true);

  for v_rec in
    select u.id
    from auth.users u
    where u.created_at >= timestamptz '2026-12-28 16:35:00+00'
      and u.deleted_at is null
      and coalesce(u.email, '') not like 'deleted+%@deleted.invalid'
      and not exists (
        select 1
        from public.coin_ledger cl
        where cl.user_id = u.id
          and cl.entry_type = 'welcome_bonus'
      )
    order by u.created_at
  loop
    if public.credit_welcome_bonus(v_rec.id) > 0 then
      v_granted := v_granted + 1;
    end if;
  end loop;

  raise notice 'welcome_bonus reenabled; retro_granted=%', v_granted;
end $$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270323000000', 'welcome_bonus_reenable_last_hour')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';
commit;
