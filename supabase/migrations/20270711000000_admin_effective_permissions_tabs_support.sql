-- =============================================================================
-- 20270711000000_admin_effective_permissions_tabs_support.sql
--
-- Admin yetkilerinde üç yetenek:
--   1) GERÇEK iptal: rolün verdiği bir özellik, kişiden geri alınabilir.
--      Yeni tablo `admin_member_permission_denials` yasağı taşır; yasak, rol
--      ve kişisel izne rağmen geçersiz kılar (super_admin hariç). Böylece
--      panelde kutusu kaldırılan her şey sunucuda da kapanır.
--   2) SEKME bazlı izin: kataloğa `<ekran>.tab.<sekme>` satırları eklenir ve
--      `master_permission` kolonuyla ana özelliğe bağlanır. Sekme, ana izin
--      etkin olduğu SÜRECE görünürdür; tek tek yasaklanabilir.
--   3) Destek ekibi "Sigo Yayıncılar" odasında yönetici: admin_members
--      değiştiğinde oda kadrosu anında tazelenir (mevcut platform odası
--      tetikleyicisi yayıncı odasını da kapsayacak şekilde genişler).
--   4) "Sigo Destek · {ad}": official_deliver, yanıtı yazan yöneticinin
--      admin_members.display_name değerini messages.support_name'e kazır;
--      messaging_message_json bu alanı taşır. Görünen ad boşsa hiçbir şey
--      değişmez — yalnız "Sigo Destek" görünür.
--
-- Geriye uyum: yasak satırı olmayan hiçbir hesap için davranış değişmez.
-- Bu dosya UYGULANMADI — canlıya "onay" ile alınacak.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1) Yasak tablosu
-- -----------------------------------------------------------------------------
create table if not exists public.admin_member_permission_denials (
  user_id uuid not null references public.admin_members (user_id) on delete cascade,
  permission text not null references public.admin_permissions_catalog (permission) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, permission)
);

comment on table public.admin_member_permission_denials is
  'Kişiden açıkça geri alınan rol/kişisel izinler ve ekran sekmeleri; super_admini etkilemez.';

alter table public.admin_member_permission_denials enable row level security;

revoke all on table public.admin_member_permission_denials from public, anon, authenticated;
grant select (user_id, permission, created_at) on public.admin_member_permission_denials to authenticated;

create policy admin_member_denials_select_own
  on public.admin_member_permission_denials for select to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 2) Katalogda sekme hiyerarşisi
-- -----------------------------------------------------------------------------
alter table public.admin_permissions_catalog
  add column if not exists master_permission text;

comment on column public.admin_permissions_catalog.master_permission is
  'Sekme izniyse devraldığı ana özellik (ör. finance.center.view); normal izinlerde null.';

insert into public.admin_permissions_catalog (permission, description, master_permission)
values
  -- Finansal Kontrol Merkezi
  ('finance_center.tab.overview', 'Sekme: Genel Bakış (Finansal Kontrol Merkezi)', 'finance.center.view'),
  ('finance_center.tab.live', 'Sekme: Canlı (Finansal Kontrol Merkezi)', 'finance.center.view'),
  ('finance_center.tab.income', 'Sekme: Gelir Analizi (Finansal Kontrol Merkezi)', 'finance.center.view'),
  ('finance_center.tab.users', 'Sekme: Kullanıcı (Finansal Kontrol Merkezi)', 'finance.center.view'),
  ('finance_center.tab.calls', 'Sekme: Görüşme (Finansal Kontrol Merkezi)', 'finance.center.view'),
  ('finance_center.tab.purchases', 'Sekme: Satın Alma (Finansal Kontrol Merkezi)', 'finance.center.view'),
  ('finance_center.tab.spending', 'Sekme: Harcama (Finansal Kontrol Merkezi)', 'finance.center.view'),
  ('finance_center.tab.agencies', 'Sekme: Ajans (Finansal Kontrol Merkezi)', 'finance.center.view'),
  ('finance_center.tab.payments', 'Sekme: Ödeme (Finansal Kontrol Merkezi)', 'finance.center.view'),
  ('finance_center.tab.ledger', 'Sekme: Coin Defteri (Finansal Kontrol Merkezi)', 'finance.center.view'),
  ('finance_center.tab.reports', 'Sekme: Raporlar (Finansal Kontrol Merkezi)', 'finance.center.view'),
  ('finance_center.tab.audit', 'Sekme: Denetim (Finansal Kontrol Merkezi)', 'finance.center.view'),
  -- Kullanıcı Detayı
  ('user_detail.tab.overview', 'Sekme: Genel Bakış (Kullanıcı Detayı)', 'users.view'),
  ('user_detail.tab.levels', 'Sekme: Seviye ve Çerçeve (Kullanıcı Detayı)', 'users.view'),
  ('user_detail.tab.finance', 'Sekme: Finans (Kullanıcı Detayı)', 'users.view'),
  ('user_detail.tab.transactions', 'Sekme: İşlemler (Kullanıcı Detayı)', 'users.view'),
  ('user_detail.tab.info', 'Sekme: Bilgi Talepleri (Kullanıcı Detayı)', 'users.view'),
  ('user_detail.tab.calls', 'Sekme: Görüşmeler (Kullanıcı Detayı)', 'users.view'),
  ('user_detail.tab.posts', 'Sekme: Gönderiler (Kullanıcı Detayı)', 'users.view'),
  ('user_detail.tab.friends', 'Sekme: Arkadaşlar (Kullanıcı Detayı)', 'users.view'),
  ('user_detail.tab.security', 'Sekme: Güvenlik (Kullanıcı Detayı)', 'users.view'),
  ('user_detail.tab.audit', 'Sekme: Admin Geçmişi (Kullanıcı Detayı)', 'users.view'),
  -- Denetim Kayıtları
  ('admin_audit.tab.admin', 'Sekme: Yönetici İşlemleri (Denetim Kayıtları)', 'audit.view'),
  ('admin_audit.tab.finance', 'Sekme: Finans Hareketleri (Denetim Kayıtları)', 'audit.view'),
  -- Otomatik Banlar
  ('auto_bans.tab.call', 'Sekme: Yayıncı Banları (Otomatik Banlar)', 'users.view'),
  ('auto_bans.tab.device', 'Sekme: Cihaz Banları (Otomatik Banlar)', 'users.view'),
  -- Sohbet Denetimi
  ('admin_chats.tab.all', 'Sekme: Tümü (Sohbet Denetimi)', 'chats.view'),
  ('admin_chats.tab.image', 'Sekme: Resimli (Sohbet Denetimi)', 'chats.view'),
  ('admin_chats.tab.video', 'Sekme: Videolu (Sohbet Denetimi)', 'chats.view'),
  -- Coin Yönetimi
  ('coins.tab.packages', 'Sekme: Paketler (Coin Yönetimi)', 'coin_packages.view'),
  ('coins.tab.promo', 'Sekme: Promosyon Coin (Coin Yönetimi)', 'coin_packages.view'),
  ('coins.tab.ledger', 'Sekme: Coin İşlemleri (Coin Yönetimi)', 'coin_packages.view'),
  -- Akış Yönetimi
  ('feed.tab.overview', 'Sekme: Genel (Akış Yönetimi)', 'feed.view'),
  ('feed.tab.posts', 'Sekme: Gönderiler (Akış Yönetimi)', 'feed.view'),
  ('feed.tab.reports', 'Sekme: Şikâyetler (Akış Yönetimi)', 'feed.view'),
  -- Finans / Çekimler
  ('finance.tab.withdrawals', 'Sekme: Çekimler (Finans)', 'finance.view'),
  ('finance.tab.overview', 'Sekme: Genel (Finans)', 'finance.view'),
  ('finance.tab.manual', 'Sekme: Manuel Ödeme (Finans)', 'finance.view'),
  ('finance.tab.bank', 'Sekme: Banka Bilgisi Verenler (Finans)', 'finance.view'),
  ('finance.tab.payments', 'Sekme: Ödemeler (Finans)', 'finance.view'),
  -- Davet Sistemi
  ('invite.tab.overview', 'Sekme: Özet (Davet Sistemi)', 'invite.view'),
  ('invite.tab.referrals', 'Sekme: Davetler (Davet Sistemi)', 'invite.view'),
  ('invite.tab.rewards', 'Sekme: Ödüller (Davet Sistemi)', 'invite.view'),
  ('invite.tab.campaign', 'Sekme: Kampanya (Davet Sistemi)', 'invite.view'),
  -- Seviye ve Çerçeveler
  ('levels.tab.distribution', 'Sekme: Dağılım (Seviye ve Çerçeveler)', 'frames.view'),
  ('levels.tab.levels', 'Sekme: Seviyeler (Seviye ve Çerçeveler)', 'frames.view'),
  ('levels.tab.broadcaster', 'Sekme: Yayıncı (Seviye ve Çerçeveler)', 'frames.view'),
  ('levels.tab.frames', 'Sekme: Çerçeveler (Seviye ve Çerçeveler)', 'frames.view'),
  -- Moderasyon
  ('moderation.tab.reports', 'Sekme: Şikâyetler (Moderasyon)', 'reports.view'),
  ('moderation.tab.kyc', 'Sekme: KYC (Moderasyon)', 'reports.view'),
  -- Platform Davetleri
  ('platform_invites.tab.all', 'Sekme: Tümü (Platform Davetleri)', 'chats.view'),
  ('platform_invites.tab.message', 'Sekme: Mesajlar (Platform Davetleri)', 'chats.view'),
  ('platform_invites.tab.call', 'Sekme: Arama İçi (Platform Davetleri)', 'chats.view'),
  -- Sorunlar / Şüpheli Hesaplar
  ('problems.tab.open', 'Sekme: Bekleyen (Sorunlar)', 'users.view'),
  ('problems.tab.reviewing', 'Sekme: İzlenen (Sorunlar)', 'users.view'),
  ('problems.tab.cases', 'Sekme: Şüpheli Kümeler (Sorunlar)', 'users.view'),
  ('problems.tab.deleted', 'Sekme: Hesabını Silenler (Sorunlar)', 'users.view'),
  ('problems.tab.all', 'Sekme: Tümü (Sorunlar)', 'users.view'),
  -- Platform Ayarları
  ('admin_settings.tab.general', 'Sekme: Platform (Platform Ayarları)', 'settings.view'),
  ('admin_settings.tab.finance', 'Sekme: Finans Ayarları (Platform Ayarları)', 'settings.view'),
  -- Yıldız Yarışmaları
  ('star.tab.overview', 'Sekme: Genel (Yıldız Yarışmaları)', 'star.view'),
  ('star.tab.contests', 'Sekme: Yarışmalar (Yıldız Yarışmaları)', 'star.view'),
  ('star.tab.moderation', 'Sekme: Bütünlük (Yıldız Yarışmaları)', 'star.view'),
  -- VIP Yönetimi
  ('vip.tab.overview', 'Sekme: Genel Bakış (VIP Yönetimi)', 'vip.view'),
  ('vip.tab.users', 'Sekme: VIP Kullanıcıları (VIP Yönetimi)', 'vip.view'),
  ('vip.tab.products', 'Sekme: Ürün Ayarları (VIP Yönetimi)', 'vip.view'),
  ('vip.tab.entitlements', 'Sekme: Ayrıcalıklar (VIP Yönetimi)', 'vip.view'),
  ('vip.tab.visibility', 'Sekme: Görünürlük (VIP Yönetimi)', 'vip.view'),
  ('vip.tab.report', 'Sekme: Raporlama (VIP Yönetimi)', 'vip.view'),
  -- Cüzdan Coin Detayı
  ('wallet_coins.tab.ozet', 'Sekme: Özet (Cüzdan Coin Detayı)', 'users.view'),
  ('wallet_coins.tab.hareketler', 'Sekme: Hareketler (Cüzdan Coin Detayı)', 'users.view'),
  ('wallet_coins.tab.kazanclar', 'Sekme: Kazançlar (Cüzdan Coin Detayı)', 'users.view'),
  ('wallet_coins.tab.gorusmeler', 'Sekme: Görüşmeler (Cüzdan Coin Detayı)', 'users.view'),
  ('wallet_coins.tab.hediyeler', 'Sekme: Hediyeler (Cüzdan Coin Detayı)', 'users.view'),
  ('wallet_coins.tab.cekimler', 'Sekme: Çekimler (Cüzdan Coin Detayı)', 'users.view')
on conflict (permission) do update
  set description = excluded.description,
      master_permission = excluded.master_permission;

-- -----------------------------------------------------------------------------
-- 3) Tek kaynaklı değerlendirme: yasağın rol/kişisel izin ve sekme devralması
-- -----------------------------------------------------------------------------
create or replace function public.admin_has_permission(p_user_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select exists (
    select 1
    from public.admin_members am
    join public.profiles_private pp on pp.user_id = am.user_id
    where am.user_id = p_user_id
      and am.active
      and pp.status = 'active'
      and (
        not am.mfa_required
        or coalesce(
          nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal',
          'aal1'
        ) = 'aal2'
      )
      and (
        am.role = 'super_admin'
        or (
          -- Yasak her şeyi ezer: rol ya da kişisel izin verse bile kapalıdır.
          not exists (
            select 1 from public.admin_member_permission_denials d
            where d.user_id = am.user_id and d.permission = p_permission
          )
          and (
            exists (
              select 1 from public.admin_role_permissions rp
              where rp.role = am.role and rp.permission = p_permission
            )
            or exists (
              select 1 from public.admin_member_permissions mp
              where mp.user_id = am.user_id and mp.permission = p_permission
            )
            or exists (
              -- Sekme devralması: sekme izni, ana özellik izni etkinse verilir.
              select 1
              from public.admin_permissions_catalog c
              where c.permission = p_permission
                and c.master_permission is not null
                and (
                  exists (
                    select 1 from public.admin_role_permissions rp2
                    where rp2.role = am.role and rp2.permission = c.master_permission
                  )
                  or exists (
                    select 1 from public.admin_member_permissions mp2
                    where mp2.user_id = am.user_id and mp2.permission = c.master_permission
                  )
                )
                and not exists (
                  select 1 from public.admin_member_permission_denials d2
                  where d2.user_id = am.user_id and d2.permission = c.master_permission
                )
            )
          )
        )
      )
  );
$function$;

create or replace function public.admin_has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select public.admin_has_permission((select auth.uid()), p_permission);
$function$;

-- -----------------------------------------------------------------------------
-- 4) admin_me: taban küme eksi yasaklar + sekme türetmesi + yasak listesi
-- -----------------------------------------------------------------------------
create or replace function public.admin_me()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_member public.admin_members;
  v_profile public.profiles;
  v_private public.profiles_private;
  v_base text[];
  v_permissions text[];
  v_denied text[];
  v_email text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_member from public.admin_members where user_id = v_uid;
  if not found or not v_member.active then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  select * into v_private from public.profiles_private where user_id = v_uid;

  if v_private.status <> 'active' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  begin
    select email into v_email from auth.users where id = v_uid;
  exception when others then
    v_email := null;
  end;

  select coalesce(array_agg(d.permission order by d.permission), '{}'::text[])
  into v_denied
  from public.admin_member_permission_denials d
  where d.user_id = v_uid;

  if v_member.role = 'super_admin' then
    select coalesce(array_agg(permission order by permission), '{}'::text[])
    into v_permissions
    from public.admin_permissions_catalog;
  else
    select coalesce(array_agg(distinct permission order by permission), '{}'::text[])
    into v_base
    from (
      select rp.permission
      from public.admin_role_permissions rp
      where rp.role = v_member.role
      union
      select mp.permission
      from public.admin_member_permissions mp
      where mp.user_id = v_uid
    ) p;

    select coalesce(array_agg(x order by x), '{}'::text[])
    into v_permissions
    from (
      select unnest(v_base)
      except
      select unnest(v_denied)
    ) e(x);

    -- Sekme türetmesi: ana izin etkin ve sekme yasaklı değilse sekmeler de verilir.
    select v_permissions || coalesce(array(
      select c.permission
      from public.admin_permissions_catalog c
      where c.master_permission is not null
        and c.master_permission = any (v_permissions)
        and not (c.permission = any (v_denied))
    ), '{}'::text[])
    into v_permissions;
  end if;

  return jsonb_build_object(
    'user_id', v_uid,
    'role', v_member.role,
    'active', v_member.active,
    'mfa_required', v_member.mfa_required,
    'display_name', v_member.display_name,
    'username', v_profile.username,
    'avatar_url', v_profile.avatar_url,
    'email', v_email,
    'status', v_private.status,
    'permissions', to_jsonb(v_permissions),
    'denied_permissions', to_jsonb(v_denied)
  );
end;
$function$;

-- -----------------------------------------------------------------------------
-- 5) admin_list_members: üç küme de görünür (rol / kişisel / yasak)
-- -----------------------------------------------------------------------------
create or replace function public.admin_list_members(p_limit integer default 50, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('admins.manage');

  select count(*) into v_total from public.admin_members;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]'::jsonb)
  into v_rows
  from (
    select
      am.user_id, pr.username, u.email, am.role, am.active, am.mfa_required,
      am.display_name, am.created_at, am.updated_at,
      coalesce((
        select jsonb_agg(distinct permission order by permission)
        from (
          select rp.permission from public.admin_role_permissions rp where rp.role = am.role
          union
          select mp.permission from public.admin_member_permissions mp where mp.user_id = am.user_id
        ) p
      ), '[]'::jsonb) as permissions,
      coalesce((
        select jsonb_agg(distinct rp.permission order by rp.permission)
        from public.admin_role_permissions rp
        where rp.role = am.role
      ), '[]'::jsonb) as role_permissions,
      coalesce((
        select jsonb_agg(distinct mp.permission order by mp.permission)
        from public.admin_member_permissions mp
        where mp.user_id = am.user_id
      ), '[]'::jsonb) as member_permissions,
      coalesce((
        select jsonb_agg(distinct d.permission order by d.permission)
        from public.admin_member_permission_denials d
        where d.user_id = am.user_id
      ), '[]'::jsonb) as denied
    from public.admin_members am
    join public.profiles pr on pr.id = am.user_id
    join auth.users u on u.id = am.user_id
    order by am.created_at
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$function$;

-- -----------------------------------------------------------------------------
-- 6) admin_upsert_admin_member: p_denied eklenir (imza genişler → drop+create)
-- -----------------------------------------------------------------------------
drop function if exists public.admin_upsert_admin_member(
  uuid, admin_role, boolean, boolean, text, text[], text
);

create or replace function public.admin_upsert_admin_member(
  p_user_id uuid,
  p_role admin_role,
  p_active boolean default true,
  p_mfa_required boolean default false,
  p_display_name text default null,
  p_permissions text[] default null,
  p_reason text default null,
  p_denied text[] default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_before jsonb;
  v_after jsonb;
  v_member public.admin_members;
begin
  perform public.admin_require('admins.manage');
  if public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_user_id is null or p_role is null then
    raise exception 'invalid_admin_member';
  end if;
  if v_name is not null and char_length(v_name) > 80 then
    raise exception 'invalid_display_name';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;
  if p_permissions is not null and exists (
    select 1 from unnest(p_permissions) perm
    where not exists (
      select 1 from public.admin_permissions_catalog c where c.permission = perm
    )
  ) then
    raise exception 'unknown_permission';
  end if;
  if p_denied is not null and exists (
    select 1 from unnest(p_denied) perm
    where perm is not null and not exists (
      select 1 from public.admin_permissions_catalog c where c.permission = perm
    )
  ) then
    raise exception 'unknown_permission';
  end if;

  if p_user_id = (select auth.uid()) and not coalesce(p_active, true) then
    raise exception 'cannot_deactivate_self';
  end if;

  if exists (
    select 1 from public.admin_members
    where user_id = p_user_id and role = 'super_admin' and active
  ) and (p_role <> 'super_admin' or not coalesce(p_active, true))
     and not exists (
       select 1 from public.admin_members
       where role = 'super_admin' and active and user_id <> p_user_id
     ) then
    raise exception 'last_super_admin';
  end if;

  select jsonb_build_object(
    'member', to_jsonb(am),
    'permissions', coalesce((
      select jsonb_agg(mp.permission order by mp.permission)
      from public.admin_member_permissions mp where mp.user_id = p_user_id
    ), '[]'::jsonb),
    'denied', coalesce((
      select jsonb_agg(d.permission order by d.permission)
      from public.admin_member_permission_denials d where d.user_id = p_user_id
    ), '[]'::jsonb)
  )
  into v_before
  from public.admin_members am where am.user_id = p_user_id;

  -- An omitted p_mfa_required now means "no aal2 requirement", which is the only reachable
  -- state while MFA is a client-side gate code. Callers that genuinely need the flag still
  -- pass it explicitly.
  insert into public.admin_members (
    user_id, role, active, mfa_required, display_name, created_by
  )
  values (
    p_user_id, p_role, coalesce(p_active, true), coalesce(p_mfa_required, false), v_name,
    (select auth.uid())
  )
  on conflict (user_id) do update
  set role = excluded.role,
      active = excluded.active,
      mfa_required = excluded.mfa_required,
      display_name = excluded.display_name
  returning * into v_member;

  if p_permissions is not null then
    delete from public.admin_member_permissions where user_id = p_user_id;
    insert into public.admin_member_permissions (user_id, permission, granted_by)
    select p_user_id, perm, (select auth.uid())
    from unnest(p_permissions) as perm
    where perm is not null
    group by perm
    on conflict do nothing;
  end if;

  -- Yasak listesi tam değiştirilir (null = dokunma).
  if p_denied is not null then
    delete from public.admin_member_permission_denials where user_id = p_user_id;
    insert into public.admin_member_permission_denials (user_id, permission, created_by)
    select p_user_id, perm, (select auth.uid())
    from unnest(p_denied) as perm
    where perm is not null
    group by perm
    on conflict do nothing;
  end if;

  v_after := jsonb_build_object(
    'member', to_jsonb(v_member),
    'permissions', coalesce((
      select jsonb_agg(mp.permission order by mp.permission)
      from public.admin_member_permissions mp where mp.user_id = p_user_id
    ), '[]'::jsonb),
    'denied', coalesce((
      select jsonb_agg(d.permission order by d.permission)
      from public.admin_member_permission_denials d where d.user_id = p_user_id
    ), '[]'::jsonb)
  );

  perform public.admin_log(
    'admin_member_upserted', 'admin_members', p_user_id::text,
    v_before, v_after, v_reason
  );

  return v_after;
end;
$function$;

revoke all on function public.admin_upsert_admin_member(
  uuid, admin_role, boolean, boolean, text, text[], text, text[]
) from public, anon;
grant execute on function public.admin_upsert_admin_member(
  uuid, admin_role, boolean, boolean, text, text[], text, text[]
) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 7) Bildirim kuyruğu alıcıları da yasağı tanır
-- -----------------------------------------------------------------------------
create or replace function public.admin_queue_recipients(p_permission text)
returns table(user_id uuid, language text)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select am.user_id, pp.language
  from public.admin_members am
  join public.profiles_private pp on pp.user_id = am.user_id
  where am.active
    and pp.status = 'active'
    and (
      am.role = 'super_admin'
      or (
        not exists (
          select 1 from public.admin_member_permission_denials d
          where d.user_id = am.user_id and d.permission = p_permission
        )
        and (
          exists (
            select 1 from public.admin_role_permissions rp
             where rp.role = am.role and rp.permission = p_permission
          )
          or exists (
            select 1 from public.admin_member_permissions mp
             where mp.user_id = am.user_id and mp.permission = p_permission
          )
        )
      )
    );
$function$;

-- -----------------------------------------------------------------------------
-- 8) Destek ekibi "Sigo Yayıncılar" odasında da yönetici
--
--    Mevcut tetikleyici yalnız "Sigo Ajanslar"ı (is_platform) eşitliyordu;
--    yayıncı odası kadrosu ancak publishers_room_ensure çağrıldığında
--    tazeleniyordu. Artık admin_members değiştiğinde iki oda da anında
--    eşitlenir. Yalnız joined_via='platform_staff' damgalı satırlar
--    yükselir/düşer; organik üyeler (yayıncılar) kendi halinde kalır.
-- -----------------------------------------------------------------------------
create or replace function public.admin_members_platform_room_staff()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_conv uuid;
begin
  select c.id into v_conv
  from public.conversations c
  where c.is_platform and c.archived_at is null
  limit 1;
  if v_conv is not null then
    perform public.group_platform_room_staff_sync(v_conv);
  end if;

  select c.id into v_conv
  from public.conversations c
  where coalesce(c.settings ->> 'system_room', '') = 'publishers'
    and c.archived_at is null
  order by c.created_at
  limit 1;
  if v_conv is not null then
    perform public.group_platform_room_staff_sync(v_conv);
  end if;

  return null;
end;
$function$;

-- -----------------------------------------------------------------------------
-- 9) Destek ismi: resmi hesabın yanıtı artık kişisini taşır
-- -----------------------------------------------------------------------------
alter table public.messages add column if not exists support_name text;

comment on column public.messages.support_name is
  'Resmî @sigo hesabı adına yanıtı yazan yöneticinin görünen adı (yanıt anında donar); boş = yalnız Sigo Destek.';

-- official_deliver: canlı tanımın tamamı + support_name enjeksiyonu.
create or replace function public.official_deliver(p_target uuid, p_kind text, p_body text, p_template text default null::text, p_sent_by uuid default null::uuid, p_attachments jsonb default '[]'::jsonb)
 returns table(delivered_message_id uuid, delivered_conversation_id uuid)
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_official uuid := public.official_account_user('sigo');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_atts jsonb := case
    when jsonb_typeof(p_attachments) = 'array' then p_attachments
    else '[]'::jsonb
  end;
  v_atts_count integer := jsonb_array_length(v_atts);
  v_kind text;
  v_pair_key text;
  v_conv uuid;
  v_msg uuid;
  v_log uuid;
  v_support_name text;
begin
  if p_target is null
     or p_kind is null
     or p_kind not in ('welcome', 'manual')
     or v_official is null
     or p_target = v_official then
    return;
  end if;

  if v_atts_count > 20 then
    return;
  end if;

  if exists (
    select 1
    from jsonb_array_elements(v_atts) as item
    where jsonb_typeof(item) is distinct from 'object'
      or coalesce(item ->> 'kind', '') not in ('image', 'video')
      or coalesce(item ->> 'url', '') not like 'https://%'
  ) then
    return;
  end if;

  if v_body is null and v_atts_count = 0 then
    return;
  end if;

  if v_body is not null and char_length(v_body) > 4000 then
    return;
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = p_target and b.blocked_id = v_official)
       or (b.blocker_id = v_official and b.blocked_id = p_target)
  ) then
    return;
  end if;

  -- Destek ismi: yanıtı yazan yöneticinin aktif kaydındaki görünen ad.
  -- Boşsa hiçbir şey yazılmaz; kullanıcı yalnız "Sigo Destek" görür.
  if p_kind = 'manual' and p_sent_by is not null then
    select left(am.display_name, 80) into v_support_name
    from public.admin_members am
    where am.user_id = p_sent_by
      and am.active
      and nullif(btrim(coalesce(am.display_name, '')), '') is not null;
  end if;

  v_kind := case
    when v_atts_count = 0 then 'text'
    when exists (
      select 1
      from jsonb_array_elements(v_atts) as item
      where item ->> 'kind' = 'image'
    ) then 'image'
    else 'video'
  end;

  if p_kind = 'welcome' then
    insert into public.official_message_log (target_user_id, kind, template)
    values (p_target, 'welcome', coalesce(nullif(btrim(p_template), ''), 'welcome'))
    on conflict (target_user_id, template) where kind = 'welcome' do nothing
    returning id into v_log;

    if v_log is null then
      return;
    end if;
  else
    insert into public.official_message_log (
      target_user_id, kind, template, sent_by
    )
    values (p_target, p_kind, p_template, p_sent_by)
    returning id into v_log;
  end if;

  v_pair_key := least(p_target::text, v_official::text)
                || ':'
                || greatest(p_target::text, v_official::text);

  insert into public.conversations (pair_key, created_by)
  values (v_pair_key, v_official)
  on conflict (pair_key) do update
    set updated_at = now()
  returning id into v_conv;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conv, v_official),
         (v_conv, p_target)
  on conflict do nothing;

  insert into public.messages (
    conversation_id, sender_id, client_id, body, kind, created_at, support_name
  )
  values (
    v_conv, v_official, gen_random_uuid(), v_body, v_kind, now(), v_support_name
  )
  returning id into v_msg;

  if v_atts_count > 0 then
    insert into public.message_attachments (
      message_id, kind, url, storage_key, file_name,
      content_type, size_bytes, duration_ms, width, height, position
    )
    select
      v_msg,
      item ->> 'kind',
      item ->> 'url',
      nullif(item ->> 'storage_key', ''),
      nullif(item ->> 'file_name', ''),
      nullif(item ->> 'content_type', ''),
      nullif(item ->> 'size_bytes', '')::bigint,
      nullif(item ->> 'duration_ms', '')::integer,
      nullif(item ->> 'width', '')::integer,
      nullif(item ->> 'height', '')::integer,
      (ordinality - 1)::integer
    from jsonb_array_elements(v_atts) with ordinality as entries(item, ordinality)
    on conflict do nothing;
  end if;

  insert into public.message_receipts (message_id, user_id)
  values (v_msg, v_official),
         (v_msg, p_target)
  on conflict do nothing;

  update public.message_receipts
     set delivered_at = coalesce(delivered_at, now()),
         read_at = coalesce(read_at, now())
   where message_id = v_msg
     and user_id = v_official;

  update public.conversations
     set last_message_at = (
           select created_at from public.messages where id = v_msg
         ),
         last_message_preview = left(coalesce(v_body, '[' || v_kind || ']'), 140),
         last_message_kind = v_kind
   where id = v_conv;

  update public.official_message_log
     set message_id = v_msg
   where id = v_log;

  return query select v_msg, v_conv;
end;
$function$;

-- messaging_message_json: support_name alanı eklendi (tek satır fark).
create or replace function public.messaging_message_json(p_message_id uuid)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select jsonb_build_object(
    'id', m.id,
    'conversation_id', m.conversation_id,
    'sender_id', m.sender_id,
    'client_id', m.client_id,
    'body', case when m.deleted_for_all then null else m.body end,
    'kind', m.kind,
    'reply_to_id', m.reply_to_id,
    'edited_at', m.edited_at,
    'deleted_at', m.deleted_at,
    'deleted_for_all', m.deleted_for_all,
    'created_at', m.created_at,
    'gift', case when m.deleted_for_all then null else m.gift end,
    'call', case when m.deleted_for_all then null else m.call end,
    'seller_offer', case when m.deleted_for_all then null else m.seller_offer end,
    'support_name', case when m.deleted_for_all then null else m.support_name end,
    -- Oda alanları (DM'de null/boş gelir; istemci dalı buna göre açılır).
    'mentions', case when m.deleted_for_all then null else m.mentions end,
    'read_count', m.read_count,
    'pinned_at', m.pinned_at,
    'forwarded_from', m.forwarded_from,
    'sent_as_agency', m.sent_as_agency,
    'sent_by_person', m.sent_by_person,
    'as_agency', case
      when m.sent_as_agency is null then null
      else jsonb_build_object(
        'id', ag.id,
        'name', ag.name,
        'slug', ag.slug,
        'logo_url', case when ag.logo_url like 'https://%' then ag.logo_url else null end,
        'username', ap.username,
        'by_person', case
          when pp.id is null then null
          else jsonb_build_object('id', pp.id, 'username', pp.username, 'first_name', pp.first_name)
        end
      )
    end,
    'sender', jsonb_build_object(
      'id', m.sender_id,
      'username', coalesce(p.username, 'deleted-user'),
      'first_name', p.first_name,
      'last_name', p.last_name,
      'avatar_url', p.avatar_url,
      'country_code', p.country_code
    ),
    'attachments', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'kind', a.kind,
        'url', a.url,
        'file_name', a.file_name,
        'content_type', a.content_type,
        'size_bytes', a.size_bytes,
        'duration_ms', a.duration_ms,
        'width', a.width,
        'height', a.height,
        'position', a.position,
        'metadata', a.metadata
      ) order by a.position, a.created_at)
      from public.message_attachments a
      where a.message_id = m.id
    ), '[]'::jsonb) end,
    'reactions', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'emoji', r.emoji))
      from public.message_reactions r
      where r.message_id = m.id
    ), '[]'::jsonb) end,
    'receipts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', rc.user_id,
        'delivered_at', rc.delivered_at,
        'read_at', rc.read_at
      ))
      from public.message_receipts rc
      where rc.message_id = m.id
    ), '[]'::jsonb),
    'translations', coalesce((
      select jsonb_object_agg(t.language, t.body)
      from public.message_translations t
      where t.message_id = m.id
        and t.user_id = (select auth.uid())
    ), '{}'::jsonb)
  )
  from public.messages m
  left join public.profiles p on p.id = m.sender_id
  left join public.agencies ag on ag.id = m.sent_as_agency
  left join public.profiles ap on ap.id = ag.agency_user_id
  left join public.profiles pp on pp.id = m.sent_by_person
  where m.id = p_message_id
    and (
      (select auth.uid()) is null
      or exists (
        select 1
        from public.conversation_participants cp
        where cp.conversation_id = m.conversation_id
          and cp.user_id = (select auth.uid())
      )
    );
$function$;

-- -----------------------------------------------------------------------------
-- 10) Backfill: iki odanın kadrosunu hemen eşitle
-- -----------------------------------------------------------------------------
do $$
declare
  v_conv uuid;
begin
  select c.id into v_conv
  from public.conversations c
  where c.is_platform and c.archived_at is null
  limit 1;
  if v_conv is not null then
    perform public.group_platform_room_staff_sync(v_conv);
  end if;

  select c.id into v_conv
  from public.conversations c
  where coalesce(c.settings ->> 'system_room', '') = 'publishers'
    and c.archived_at is null
  order by c.created_at
  limit 1;
  if v_conv is not null then
    perform public.group_platform_room_staff_sync(v_conv);
  end if;
exception when others then
  raise notice 'staff backfill skipped: %', sqlerrm;
end $$;

-- -----------------------------------------------------------------------------
-- 11) Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270711000000', 'admin_effective_permissions_tabs_support')
on conflict (version) do update set name = excluded.name;

commit;
