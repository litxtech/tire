-- 20270426000000_signup_block_ella_cluster_ip.sql
-- Ella hoş geldin bonusu kümesine kayıt engeli.
--
-- Bulgu (2026-12-29): 178.162.240.175 (Frankfurt, barındırma/VPN çıkışı)
-- üzerinden 7,5 dakika içinde üç avatarsız Google hesabı açıldı
-- (djcdnaxjejsj 04:08:07, djdjddfjs76 04:09:06, cjddjxndddj 04:15:37 UTC).
-- Üçü de Play kurulumu, Android 13 / 2201117SG, app 1.3.1; 60 bonusun
-- 50'sini @ella'da tek dakikalık aramada yakma kalıbındalar.
--
-- 1) signup_block_rules tablosuna signup_ip kuralı eklenir (platform bağımsız).
--    GoTrue'nun auth.users BEFORE INSERT tetikleyicisinde `request.headers`
--    görünmediği için (signup_guard_log: 411/411 has_headers = false) IP
--    kuralı orada tek başına işlemez.
-- 2) IP'nin gerçekten göründüğü yerlerde (PostgREST istemci RPC'leri
--    record_user_acquisition ve report_signup_device → user_acquisition /
--    user_device_stable.signup_ip) kuralı uygulayan tetikleyici eklenir:
--    kayıttan sonraki 48 saat içindeki yeni bir hesabın ilk kayıt IP'si
--    kuralla eşleşirse hesap anında askıya alınır (profiles_private.status
--    = 'suspended', auth.users.banned_until = +100 yıl, oturumlar silinir),
--    denetim kaydı düşer ve yöneticilere bildirim gider. Böylece engellenen
--    IP'den açılan yeni kayıtlar kullanılamaz hale gelir.
--
-- Kurucu/test (litxtech.com), yönetici (admin_members) ve resmi hesap
-- (official_accounts) muafiyetleri korunur. Kural 90 gün geçerlidir
-- (barındırma IP'si yeniden tahsis edilebilir; süre sonunda kendiliğinden
-- pasifleşir). Bekleyen/mevcut hesaplara geçmişe dönük dokunulmaz.
begin;

-- ---------------------------------------------------------------------------
-- 1) Kural
-- ---------------------------------------------------------------------------
insert into public.signup_block_rules (kind, value, platform, reason, enabled, expires_at)
values (
  'signup_ip',
  '178.162.240.175',
  null,
  'Ella bonus kümesi: Frankfurt barındırma/VPN çıkışı; 7,5 dk içinde 3 avatarsız Google hesabı (2026-12-29 04:08–04:15 UTC).',
  true,
  timestamptz '2027-03-29 00:00:00+00'
)
on conflict (kind, value, coalesce(platform, '')) do update
  set enabled = excluded.enabled,
      reason = excluded.reason,
      expires_at = excluded.expires_at;

-- ---------------------------------------------------------------------------
-- 2) Uygulayıcı: eşleşen IP'den açılmış taze hesabı askıya alır
-- ---------------------------------------------------------------------------
create or replace function public.signup_ip_block_check(
  p_user_id uuid,
  p_ip inet,
  p_platform text default null
)
returns text
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text;
  v_created timestamptz;
  v_reason text;
  v_status public.account_status;
  v_username text;
  v_reason_short text;
begin
  if p_user_id is null or p_ip is null then
    return null;
  end if;

  select u.email, u.created_at
    into v_email, v_created
    from auth.users u
   where u.id = p_user_id;
  if not found then
    return null;
  end if;

  -- Kurucu/test, yönetici ve resmi hesaplar muaf.
  if public.email_domain_of(v_email) = 'litxtech.com' then
    return null;
  end if;
  if exists (select 1 from public.admin_members am where am.user_id = p_user_id)
     or exists (select 1 from public.official_accounts oa where oa.user_id = p_user_id) then
    return null;
  end if;

  -- Yalnız taze hesaplar: eski bir hesabın aynı IP'yi sonradan görmesi engellenmez.
  if v_created < now() - interval '48 hours' then
    return null;
  end if;

  select r.reason
    into v_reason
    from public.signup_block_rules r
   where r.enabled
     and (r.expires_at is null or r.expires_at > now())
     and r.kind = 'signup_ip'
     and r.value = host(p_ip)
     and (r.platform is null or r.platform = lower(coalesce(p_platform, '')))
   limit 1;
  if v_reason is null then
    return null;
  end if;

  select pp.status
    into v_status
    from public.profiles_private pp
   where pp.user_id = p_user_id
   for update;
  if not found then
    return null;
  end if;

  if v_status not in ('active', 'restricted') then
    return 'skipped:' || v_status::text;
  end if;

  select p.username
    into v_username
    from public.profiles p
   where p.id = p_user_id;

  v_reason_short := left('Kayıt engeli (IP): ' || v_reason, 500);

  update public.profiles_private
     set status = 'suspended',
         suspended_until = null,
         suspension_reason = v_reason_short
   where user_id = p_user_id;

  update auth.users
     set banned_until = now() + interval '100 years',
         updated_at = now()
   where id = p_user_id;

  delete from auth.sessions where user_id = p_user_id;

  begin
    perform public.account_notify(p_user_id, 'banned', null, v_reason_short);
  exception when others then
    null;
  end;

  insert into public.admin_audit_log (action, entity, entity_id, after_data, reason, ip)
  values (
    'signup_block_ip_enforced',
    'users',
    p_user_id::text,
    jsonb_build_object(
      'rule_kind', 'signup_ip',
      'rule_value', host(p_ip),
      'username', v_username,
      'status_before', v_status::text
    ),
    left(v_reason, 500),
    p_ip
  );

  begin
    perform public.notify_admins_queue_event(
      'signup_block_ip_enforced',
      'users.view',
      'Kayıt engeli: engellenen IP''den yeni hesap',
      'Signup block: new account from blocked IP',
      'Engellenen IP ' || host(p_ip) || ' üzerinden açılan '
        || coalesce(v_username, left(p_user_id::text, 8))
        || ' hesabı otomatik askıya alındı.',
      'Account ' || coalesce(v_username, left(p_user_id::text, 8))
        || ' created from blocked IP ' || host(p_ip)
        || ' was auto-suspended.',
      '/admin/users/' || p_user_id::text,
      'user',
      p_user_id,
      p_user_id,
      jsonb_build_object('ip', host(p_ip), 'rule', v_reason)
    );
  exception when others then
    null;
  end;

  return 'enforced';
end;
$$;

revoke all on function public.signup_ip_block_check(uuid, inet, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) user_acquisition.signup_ip yazıldığında (record_user_acquisition /
--    report_signup_device) kuralı uygula
-- ---------------------------------------------------------------------------
create or replace function public.signup_ip_block_on_acquisition()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if new.signup_ip is null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.signup_ip is not distinct from old.signup_ip then
      return new;
    end if;
  end if;

  begin
    perform public.signup_ip_block_check(new.user_id, new.signup_ip, new.platform);
  exception when others then
    raise warning 'signup_ip_block_check (acquisition) failed: %', sqlerrm;
  end;

  return new;
end;
$$;

drop trigger if exists signup_ip_block_on_acquisition on public.user_acquisition;
create trigger signup_ip_block_on_acquisition
  after insert or update of signup_ip on public.user_acquisition
  for each row
  execute function public.signup_ip_block_on_acquisition();

-- ---------------------------------------------------------------------------
-- 4) report_signup_device kalıcı cihaz kaydına IP yazdığında da aynı kapı
-- ---------------------------------------------------------------------------
create or replace function public.signup_ip_block_on_stable_device()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if new.signup_ip is null then
    return new;
  end if;

  begin
    perform public.signup_ip_block_check(new.user_id, new.signup_ip, new.platform);
  exception when others then
    raise warning 'signup_ip_block_check (stable_device) failed: %', sqlerrm;
  end;

  return new;
end;
$$;

drop trigger if exists signup_ip_block_on_stable_device on public.user_device_stable;
create trigger signup_ip_block_on_stable_device
  after insert on public.user_device_stable
  for each row
  execute function public.signup_ip_block_on_stable_device();

revoke all on function public.signup_ip_block_on_acquisition() from public, anon, authenticated;
revoke all on function public.signup_ip_block_on_stable_device() from public, anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270426000000', 'signup_block_ella_cluster_ip')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';
commit;
