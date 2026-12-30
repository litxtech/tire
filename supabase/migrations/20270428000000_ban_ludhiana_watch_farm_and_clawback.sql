-- 20270428000000_ban_ludhiana_watch_farm_and_clawback.sql
-- Ludhiana (Punjab, Hindistan) gözlem/saat-fotoğrafı kayıt çiftliği:
-- 28-29 Aralık 2026 dalgasının kapatılması + tüm çiftlik coinlerinin geri alınması.
--
-- Bulgu (2026-12-29): Ekran görüntüsündeki "Jddj" profili (japjotsingh5678)
-- ve aynı beyaz eldiven / muz yaprağı / Casio kol saati fotoğraf setini
-- kullanan 6 hesap daha, 27 Aralık'ta cihaz banı yediğimiz Ludhiana
-- çiftliğinin (fkfjf, hgg, hfggff, vvbf, hfdjdj, dhdh, jxcj, gfjdj, gfff)
-- yeni dalgasıdır. Tümü CPH2767 / Android 17 / uygulama 1.3.1; 223.188.80.250
-- ve 38.137.31.48 (Ludhiana) IP'lerinden açıldı; hhdj cihazı banlı gfff ile
-- aynı (562e21b4...). Gmail adresleri operatörün Japjot / Bhavjot Singh
-- olduğunu gösteriyor.
--
-- 28 Aralık 04:45 - 29 Aralık 05:04 arasında 14 yeni hesap açıldı ve çiftlik
-- 3.535 ücretsiz coin üretti (2.710 görev ödülü + 525 davet halkası ödülü +
-- 300 hoş geldin bonusu); 1.620'sini gerçek yayıncılara hediye/arama olarak
-- harcadı, 1.915'i 16 cüzdanda kalmıştı. 27 Aralık dalgasının banlı
-- hesaplarında da 1.857 coin geri alınmamış hâlde duruyordu.
--
-- Bu migration:
--   1) Çiftliğin 23 hesabının (14 aktif + 27 Aralık'tan banlı 9) coin
--      cüzdanlarını admin_adjust_coin_wallet ile sıfırlar (bonus + purchased;
--      hepsi bonus, purchased 0). Toplam geri alınan: 3.437 coin.
--      1.620 coinlik gerçek yayıncılara giden kısma dokunulmaz.
--   2) 14 aktif hesabı admin_ban_user ile kalıcı askıya alır (profil
--      suspended, auth ban, oturumlar silinir, kullanıcıya bildirim).
--   3) device_auto_ban_cases + device_auto_ban_accounts kaydı açar
--      (cihaz izi: gfff ile paylaşılan 562e21b4...) ve audit log düşer.
--   4) signup_block_rules: 223.188.80.250 ve 38.137.31.48 IP'leri (90 gün)
--      ile nex.edu.kg, vbgvd.com, jgkcr.com, wzjpj.com, yopmail.com geçici
--      e-posta alan adları engellenir. IP kuralı, mevcut
--      signup_ip_block_on_acquisition / signup_ip_block_on_stable_device
--      tetikleyicileriyle bu IP'lerden açılan taze hesapları anında askıya alır.
--
-- Not: 27 Aralık Bengaluru (40 hesap), 2 hesap (93ed1b16) ve 3 hesap
-- (c699b3a6) vakalarının cüzdanlarında toplam ~617 coin duruyor; bu
-- migration onlara dokunmaz.
begin;

do $$
declare
  v_admin constant uuid := '75e65104-52d6-45b5-800e-fbf30162a190';
  v_case_hash constant text := '562e21b40a268d0ace9fe983cd88428f1dcbd788a0070105383b20864e6a8da6';
  v_reason constant text :=
    'Ludhiana gözlem/saat-fotoğrafı kayıt çiftliği (28-29 Ara 2026 dalgası; CPH2767 / Android 17; 27 Ara cihaz banından dönen çiftlik): sahte saat fotoğrafları, davet halkası ve görev ödülü istismarı.';
  v_claw_reason constant text :=
    'Ludhiana gözlem çiftliği (27 Ara + 28-29 Ara 2026): istismarla üretilen ücretsiz coinler geri alındı.';
  v_active uuid[] := array[
    '9b2b9fa7-1d5d-4c77-87ff-977299386ae6', -- japjotsinghpannu7463 (Hidu)
    '89e2e81d-0c15-40ba-83bd-ce8593319732', -- htdjdj
    'b98afc74-8e4b-41c1-ac2d-16a76072caf1', -- hdhdhd
    '8caa1b0c-bf0f-433f-b978-7aa0a823826f', -- japjotsingh5678 (Jddj Bddb)
    '497f2cba-8817-4245-bd58-444765816b60', -- hhdj
    'fe94021f-98bb-4b23-b1e0-d5bfa1038cac', -- cbcjfj
    '23f1508d-c19a-4e29-aee6-7c3ced3369f9', -- singh6466
    'b3923360-d7e3-47c0-b980-5ef5135e9ce4', -- cnhffh
    'acdefac4-e1e0-428a-8946-f174c04543d1', -- fudh
    'cce16422-0cf7-469d-84c0-5064ca9041bf', -- gddh
    '0d8c69da-47f0-418a-ad98-2223a7a10e05', -- jfhdhd
    '28876e01-7f3b-4dba-b239-28e0eb855be3', -- fhfjfj
    '64f65835-1ee8-4fdb-8b8d-0a957e300b42', -- hfhfj
    'aa466945-27b1-46be-aaa5-7e32f947b988'  -- vfdrvgd
  ]::uuid[];
  v_old uuid[] := array[
    '6eb0d9d3-0604-4ac2-83be-bbf3123d0d1a', -- fkfjf
    'a81dc6e4-697e-4036-bcb0-fc9524623207', -- hgg
    'faf6e077-dcb8-465c-a341-e3156286fc85', -- hfggff
    '8af6ef22-2e02-42dc-9a5c-e7f3c482cc85', -- vvbf
    '6ece274b-d864-4f92-a55a-5df37609bd42', -- hfdjdj
    '60c8d5aa-31da-444b-8fec-abd1acef7d66', -- dhdh
    'f2abcd9e-f190-45b4-a1d7-24c92da30ea9', -- jxcj
    '92561d8d-9f1c-4f71-b467-4608b9983162', -- gfjdj
    'f0fa10f5-88ca-48fc-b2ae-064a62604de8'  -- gfff
  ]::uuid[];
  v_all uuid[];
  v_case uuid;
  v_row record;
  v_uid uuid;
  v_ids jsonb;
  v_names jsonb;
  v_total integer;
begin
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text,
    true
  );
  v_all := v_active || v_old;

  -- 1) Coinleri geri al (bakiyeler 0'a çekilir; defter + denetim izi yazılır)
  select coalesce(sum(w.bonus_coins + w.purchased_coins), 0)::integer
    into v_total
    from public.coin_wallets w
   where w.user_id = any (v_all);

  for v_row in
    select w.user_id, w.purchased_coins, w.bonus_coins
      from public.coin_wallets w
     where w.user_id = any (v_all)
       and (w.purchased_coins <> 0 or w.bonus_coins <> 0)
     order by w.user_id
  loop
    perform public.admin_adjust_coin_wallet(
      v_row.user_id,
      -v_row.purchased_coins,
      -v_row.bonus_coins,
      v_claw_reason,
      'ludhiana-watch-farm-20261229-clawback:' || v_row.user_id::text
    );
  end loop;

  -- 2) Cihaz banı vakası (aktif 14 hesap; status_before = 'active')
  select jsonb_agg(p.id order by p.created_at), jsonb_agg(p.username order by p.created_at)
    into v_ids, v_names
    from public.profiles p
   where p.id = any (v_active);

  insert into public.device_auto_ban_cases (device_hash, account_count, reason)
  values (v_case_hash, cardinality(v_active), v_reason)
  returning id into v_case;

  insert into public.device_auto_ban_accounts (case_id, user_id, username, status_before, banned_at)
  select v_case, p.id, p.username, pp.status, now()
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
   where p.id = any (v_active)
  on conflict (case_id, user_id) do nothing;

  -- 3) Aktif 14 hesabı kalıcı askıya al
  foreach v_uid in array v_active loop
    perform public.admin_ban_user(v_uid, null, v_reason);
  end loop;

  insert into public.admin_audit_log (action, entity, entity_id, after_data, reason)
  values (
    'device_auto_banned',
    'device_auto_ban_cases',
    v_case::text,
    jsonb_build_object(
      'source', 'manual_device_ban_2026_12_29',
      'user_ids', v_ids,
      'usernames', v_names,
      'device_hash', v_case_hash,
      'triggered_by', null,
      'account_count', cardinality(v_active),
      'clawback_coins', v_total
    ),
    v_reason
  );
end $$;

-- 4) Kayıt engelleri
insert into public.signup_block_rules (kind, value, platform, reason, enabled, expires_at)
values
  (
    'signup_ip',
    '223.188.80.250',
    null,
    'Ludhiana gözlem/saat-fotoğrafı çiftliği IP adresi (28-29 Ara 2026 dalgası, 11 hesap)',
    true,
    timestamptz '2027-03-29 00:00:00+00'
  ),
  (
    'signup_ip',
    '38.137.31.48',
    null,
    'Ludhiana gözlem/saat-fotoğrafı çiftliği IP adresi (Ludhiana; 28-29 Ara 2026 dalgası)',
    true,
    timestamptz '2027-03-29 00:00:00+00'
  ),
  (
    'email_domain',
    'nex.edu.kg',
    null,
    'Ludhiana gözlem çiftliği geçici e-posta alan adı (28 Ara 2026)',
    true,
    null
  ),
  (
    'email_domain',
    'vbgvd.com',
    null,
    'Ludhiana gözlem çiftliği geçici e-posta alan adı (28 Ara 2026)',
    true,
    null
  ),
  (
    'email_domain',
    'jgkcr.com',
    null,
    'Ludhiana gözlem çiftliği geçici e-posta alan adı (28-29 Ara 2026)',
    true,
    null
  ),
  (
    'email_domain',
    'wzjpj.com',
    null,
    'Ludhiana gözlem çiftliği geçici e-posta alan adı (28 Ara 2026)',
    true,
    null
  ),
  (
    'email_domain',
    'yopmail.com',
    null,
    'Ludhiana gözlem çiftliği geçici e-posta alan adı (28 Ara 2026; yalnız bu çiftlik kullanıyor)',
    true,
    null
  )
on conflict (kind, value, coalesce(platform, '')) do update
  set enabled = excluded.enabled,
      reason = excluded.reason,
      expires_at = excluded.expires_at;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270428000000', 'ban_ludhiana_watch_farm_and_clawback')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
