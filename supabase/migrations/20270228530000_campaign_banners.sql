-- 2026-12-24 — Kampanya Bannerları (uygulama içi reklam panosu).
-- Keşfet başlığındaki boş alanda, yuvarlak kısayol düğmelerinin yanında dönen
-- parıltılı bannerlar. Yönetici mobil yönetim panelinden kampanyayı yazar,
-- hazır şablonlardan birini seçer ve bannerın dokununca açılacağı sekme/özelliği
-- seçer; kod, rota veya teknik alan görmez.
--
-- Davranış:
--   * Yalnızca status='live' ve zaman penceresi açık olan satırlar istemciye
--     görünür; bu koşul RLS politikasının kendisindedir, istemci filtresi değil.
--   * Bir konumda (placement) en fazla 6 canlı banner döner; sıra priority ile
--     belirlenir (küçük önce). İstemci 10 saniyede bir sıradakine geçer.
--   * Metinler kaynak dilde (tr) zorunlu, İngilizce karşılıkları opsiyoneldir.
--     İngilizce boşsa istemci kaynak metni kullanır.
--
-- Güvenlik: tabloda RLS açık; yazma yetkisi hiçbir istemci rolüne verilmedi.
-- Okuma yalnızca oturum açmış kullanıcılara, yayında olan satırla sınırlı.
-- Tüm yazma işlemleri admin_require('campaigns.manage') + admin_log üzerinden
-- yürütülür ve denetim kaydına hedef rota, şablon ve neden işlenir.

-- ---------------------------------------------------------------------------
-- Tablo
-- ---------------------------------------------------------------------------

create table if not exists public.campaign_banners (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9][a-z0-9_-]{2,63}$'),
  placement text not null default 'discover_header'
    check (placement in ('discover_header')),
  template text not null default 'coin'
    check (template in ('coin', 'bonus', 'vip', 'gift', 'event', 'hot')),

  title text not null check (char_length(btrim(title)) between 2 and 46),
  subtitle text check (subtitle is null or char_length(btrim(subtitle)) between 2 and 60),
  cta_label text check (cta_label is null or char_length(btrim(cta_label)) between 1 and 18),
  badge text check (badge is null or char_length(btrim(badge)) between 1 and 16),

  title_en text check (title_en is null or char_length(btrim(title_en)) between 2 and 46),
  subtitle_en text check (subtitle_en is null or char_length(btrim(subtitle_en)) between 2 and 60),
  cta_label_en text check (cta_label_en is null or char_length(btrim(cta_label_en)) between 1 and 18),
  badge_en text check (badge_en is null or char_length(btrim(badge_en)) between 1 and 16),

  target_key text not null check (target_key ~ '^[a-z][a-z0-9_.]{1,63}$'),
  target_route text not null check (target_route ~ '^/[A-Za-z0-9_/?=&.#-]{1,199}$'),

  status text not null default 'draft'
    check (status in ('draft', 'live', 'paused', 'expired')),
  priority smallint not null default 100,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,

  constraint campaign_banners_window_check check (ends_at is null or ends_at > starts_at)
);

comment on table public.campaign_banners is
  'Uygulama içinde dönen kampanya/reklam bannerları; yönetici panosundan yönetilir.';
comment on column public.campaign_banners.template is
  'Hazır banner görünümü: coin, bonus, vip, gift, event, hot. Renk ve ikon şablonu uygulamada tanımlı.';
comment on column public.campaign_banners.target_route is
  'Banner dokununca açılacak uygulama içi rota (uygulama özelliği kataloğundan seçilir).';

create index if not exists campaign_banners_slot_idx
  on public.campaign_banners (placement, status, priority, ends_at);

-- ---------------------------------------------------------------------------
-- Erişim yetkileri
-- ---------------------------------------------------------------------------

alter table public.campaign_banners enable row level security;

revoke all on public.campaign_banners from public, anon, authenticated;

-- İstemci okuması: yalnızca oturum açmış kullanıcı, yalnızca yayında ve zaman
-- penceresi açık satırlar. Süresi dolan satır tek bir sorguda kaybolur.
drop policy if exists campaign_banners_client_read on public.campaign_banners;
create policy campaign_banners_client_read
  on public.campaign_banners for select to authenticated
  using (
    status = 'live'
    and starts_at <= now()
    and (ends_at is null or ends_at > now())
  );

grant select on public.campaign_banners to authenticated;

-- ---------------------------------------------------------------------------
-- Süresi dolanları otomatik kapatma (istemci yoklama yapmaz, pg_cron sürer)
-- RLS politikası süresi dolan satırı zaten anında gizler; bu iş yalnızca
-- yönetici listesinin durum etiketini gerçeyle eşit tutar.
-- ---------------------------------------------------------------------------

create or replace function public.expire_campaign_banners()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  update public.campaign_banners
  set status = 'expired', updated_at = now()
  where status = 'live' and ends_at is not null and ends_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.expire_campaign_banners() from public, anon, authenticated;
grant execute on function public.expire_campaign_banners() to service_role;

-- Zamanlanmış iş; pg_cron yoksa göç yine başarılıdır (banner süresi RLS ile dolar).
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron kurulu değil; expire_campaign_banners zamanlanmadı.';
    return;
  end if;
  begin
    perform cron.unschedule('expire_campaign_banners');
  exception when others then
    null;
  end;
  perform cron.schedule(
    'expire_campaign_banners',
    '*/15 * * * *',
    $job$select public.expire_campaign_banners();$job$
  );
exception when others then
  raise notice 'expire_campaign_banners zamanlanamadı: %', sqlerrm;
end;
$$;

-- ---------------------------------------------------------------------------
-- Yönetici okuma
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_campaign_banners()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_items jsonb;
begin
  perform public.admin_require('campaigns.view');
  select coalesce(
    jsonb_agg(row_obj order by is_live desc, priority asc, created_at desc),
    '[]'::jsonb
  )
  into v_items
  from (
    select
      b.priority,
      b.created_at,
      (b.status = 'live') as is_live,
      jsonb_build_object(
        'id', b.id,
        'code', b.code,
        'placement', b.placement,
        'template', b.template,
        'title', b.title,
        'subtitle', b.subtitle,
        'cta_label', b.cta_label,
        'badge', b.badge,
        'title_en', b.title_en,
        'subtitle_en', b.subtitle_en,
        'cta_label_en', b.cta_label_en,
        'badge_en', b.badge_en,
        'target_key', b.target_key,
        'target_route', b.target_route,
        'status', b.status,
        'priority', b.priority,
        'starts_at', b.starts_at,
        'ends_at', b.ends_at,
        'created_at', b.created_at,
        'updated_at', b.updated_at
      ) as row_obj
    from public.campaign_banners b
  ) s;
  return v_items;
end;
$$;

revoke all on function public.admin_list_campaign_banners() from public, anon, authenticated;
grant execute on function public.admin_list_campaign_banners() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Yönetici kayıt/güncelleme
-- ---------------------------------------------------------------------------

create or replace function public.admin_save_campaign_banner(
  p_id uuid default null,
  p_code text default null,
  p_template text default 'coin',
  p_title text default null,
  p_subtitle text default null,
  p_cta_label text default null,
  p_badge text default null,
  p_title_en text default null,
  p_subtitle_en text default null,
  p_cta_label_en text default null,
  p_badge_en text default null,
  p_target_key text default null,
  p_target_route text default null,
  p_status text default 'draft',
  p_priority smallint default 100,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_title text := btrim(coalesce(p_title, ''));
  v_subtitle text := nullif(btrim(coalesce(p_subtitle, '')), '');
  v_cta text := nullif(btrim(coalesce(p_cta_label, '')), '');
  v_badge text := nullif(btrim(coalesce(p_badge, '')), '');
  v_title_en text := nullif(btrim(coalesce(p_title_en, '')), '');
  v_subtitle_en text := nullif(btrim(coalesce(p_subtitle_en, '')), '');
  v_cta_en text := nullif(btrim(coalesce(p_cta_label_en, '')), '');
  v_badge_en text := nullif(btrim(coalesce(p_badge_en, '')), '');
  v_template text := lower(btrim(coalesce(p_template, 'coin')));
  v_status text := lower(btrim(coalesce(p_status, 'draft')));
  v_target_key text := lower(btrim(coalesce(p_target_key, '')));
  v_target_route text := btrim(coalesce(p_target_route, ''));
  v_priority smallint := coalesce(p_priority, 100);
  v_starts timestamptz := coalesce(p_starts_at, now());
  v_ends timestamptz := p_ends_at;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_row public.campaign_banners;
begin
  perform public.admin_require('campaigns.manage');

  if v_code !~ '^[a-z0-9][a-z0-9_-]{2,63}$' then
    raise exception 'invalid_banner_code';
  end if;
  if v_template not in ('coin', 'bonus', 'vip', 'gift', 'event', 'hot') then
    raise exception 'invalid_banner_template';
  end if;
  if v_status not in ('draft', 'live', 'paused', 'expired') then
    raise exception 'invalid_banner_status';
  end if;
  if char_length(v_title) < 2 or char_length(v_title) > 46 then
    raise exception 'invalid_banner_title';
  end if;
  if v_subtitle is not null and char_length(v_subtitle) > 60 then
    raise exception 'invalid_banner_subtitle';
  end if;
  if v_cta is not null and char_length(v_cta) > 18 then
    raise exception 'invalid_banner_cta';
  end if;
  if v_badge is not null and char_length(v_badge) > 16 then
    raise exception 'invalid_banner_badge';
  end if;
  if v_title_en is not null and char_length(v_title_en) > 46 then
    raise exception 'invalid_banner_title';
  end if;
  if v_subtitle_en is not null and char_length(v_subtitle_en) > 60 then
    raise exception 'invalid_banner_subtitle';
  end if;
  if v_cta_en is not null and char_length(v_cta_en) > 18 then
    raise exception 'invalid_banner_cta';
  end if;
  if v_badge_en is not null and char_length(v_badge_en) > 16 then
    raise exception 'invalid_banner_badge';
  end if;
  if v_target_key !~ '^[a-z][a-z0-9_.]{1,63}$' then
    raise exception 'invalid_banner_target';
  end if;
  if v_target_route !~ '^/[A-Za-z0-9_/?=&.#-]{1,199}$' then
    raise exception 'invalid_banner_target';
  end if;
  if position('[' in v_target_route) > 0 then
    raise exception 'invalid_banner_target';
  end if;
  if v_priority < 1 or v_priority > 1000 then
    raise exception 'invalid_banner_priority';
  end if;
  if v_ends is not null and v_ends <= v_starts then
    raise exception 'invalid_banner_window';
  end if;
  if v_status = 'live' and v_ends is not null and v_ends <= now() then
    raise exception 'invalid_banner_window';
  end if;

  if p_id is null then
    if exists (select 1 from public.campaign_banners where code = v_code) then
      raise exception 'banner_code_exists';
    end if;
    insert into public.campaign_banners (
      code, placement, template,
      title, subtitle, cta_label, badge,
      title_en, subtitle_en, cta_label_en, badge_en,
      target_key, target_route, status, priority, starts_at, ends_at,
      created_by, updated_by, updated_at
    ) values (
      v_code, 'discover_header', v_template,
      v_title, v_subtitle, v_cta, v_badge,
      v_title_en, v_subtitle_en, v_cta_en, v_badge_en,
      v_target_key, v_target_route, v_status, v_priority, v_starts, v_ends,
      v_uid, v_uid, now()
    )
    returning * into v_row;

    perform public.admin_log(
      'campaign_banner_created', 'campaign_banners', v_row.id::text,
      null,
      jsonb_build_object(
        'code', v_row.code, 'template', v_row.template, 'status', v_row.status,
        'title', v_row.title, 'target_route', v_row.target_route,
        'starts_at', v_row.starts_at, 'ends_at', v_row.ends_at
      ),
      v_reason
    );
  else
    select to_jsonb(b) into v_before from public.campaign_banners b where b.id = p_id;
    if v_before is null then
      raise exception 'banner_not_found';
    end if;
    if exists (
      select 1 from public.campaign_banners b
      where b.code = v_code and b.id <> p_id
    ) then
      raise exception 'banner_code_exists';
    end if;

    update public.campaign_banners set
      code = v_code,
      template = v_template,
      title = v_title,
      subtitle = v_subtitle,
      cta_label = v_cta,
      badge = v_badge,
      title_en = v_title_en,
      subtitle_en = v_subtitle_en,
      cta_label_en = v_cta_en,
      badge_en = v_badge_en,
      target_key = v_target_key,
      target_route = v_target_route,
      status = v_status,
      priority = v_priority,
      starts_at = v_starts,
      ends_at = v_ends,
      updated_by = v_uid,
      updated_at = now()
    where id = p_id
    returning * into v_row;

    perform public.admin_log(
      'campaign_banner_updated', 'campaign_banners', v_row.id::text,
      v_before - 'updated_at',
      jsonb_build_object(
        'code', v_row.code, 'template', v_row.template, 'status', v_row.status,
        'title', v_row.title, 'target_route', v_row.target_route,
        'starts_at', v_row.starts_at, 'ends_at', v_row.ends_at
      ),
      v_reason
    );
  end if;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_save_campaign_banner(
  uuid, text, text, text, text, text, text, text, text, text, text, text, text, text, smallint,
  timestamptz, timestamptz, text
) from public, anon, authenticated;

grant execute on function public.admin_save_campaign_banner(
  uuid, text, text, text, text, text, text, text, text, text, text, text, text, text, smallint,
  timestamptz, timestamptz, text
) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Yönetici durum değiştirme ve silme
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_campaign_banner_status(
  p_id uuid,
  p_status text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_row public.campaign_banners;
begin
  perform public.admin_require('campaigns.manage');
  if v_status not in ('draft', 'live', 'paused', 'expired') then
    raise exception 'invalid_banner_status';
  end if;

  select to_jsonb(b) into v_before from public.campaign_banners b where b.id = p_id;
  if v_before is null then
    raise exception 'banner_not_found';
  end if;
  if v_status = 'live'
     and coalesce((v_before->>'ends_at')::timestamptz, now() + interval '1 day') <= now() then
    raise exception 'invalid_banner_window';
  end if;

  update public.campaign_banners
  set status = v_status, updated_by = auth.uid(), updated_at = now()
  where id = p_id
  returning * into v_row;

  perform public.admin_log(
    'campaign_banner_status', 'campaign_banners', v_row.id::text,
    jsonb_build_object('status', v_before->>'status'),
    jsonb_build_object('status', v_row.status, 'code', v_row.code),
    v_reason
  );
  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_set_campaign_banner_status(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_set_campaign_banner_status(uuid, text, text)
  to authenticated, service_role;

create or replace function public.admin_delete_campaign_banner(
  p_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('campaigns.manage');
  if v_reason is null then
    raise exception 'reason_required';
  end if;

  select to_jsonb(b) into v_before from public.campaign_banners b where b.id = p_id;
  if v_before is null then
    raise exception 'banner_not_found';
  end if;

  delete from public.campaign_banners where id = p_id;

  perform public.admin_log(
    'campaign_banner_deleted', 'campaign_banners', p_id::text,
    jsonb_build_object('code', v_before->>'code', 'title', v_before->>'title'),
    null, v_reason
  );
  return jsonb_build_object('deleted', true, 'id', p_id);
end;
$$;

revoke all on function public.admin_delete_campaign_banner(uuid, text)
  from public, anon, authenticated;
grant execute on function public.admin_delete_campaign_banner(uuid, text)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description) values
  ('campaigns.view', 'Kampanya bannerlarını listeleme'),
  ('campaigns.manage', 'Kampanya bannerı oluşturma, düzenleme, yayına alma ve silme')
on conflict do nothing;

insert into public.admin_role_permissions (role, permission) values
  ('super_admin', 'campaigns.view'),
  ('super_admin', 'campaigns.manage'),
  ('admin', 'campaigns.view'),
  ('admin', 'campaigns.manage')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Başlangıç kampanyaları
--   * Coin kampanyası yayında: Keşfet başlığında anında görünür.
--   * VIP ve hediye taslak olarak durur; yönetici panodan yayına alır.
-- ---------------------------------------------------------------------------

insert into public.campaign_banners (
  code, placement, template, title, subtitle, cta_label, badge,
  title_en, subtitle_en, cta_label_en, badge_en,
  target_key, target_route, status, priority, starts_at, ends_at
) values
  (
    'coin_topup', 'discover_header', 'coin',
    'Coin bakiyeni yükle', 'Sohbet ve görüşmeler için', 'Yükle', null,
    'Top up your coins', 'For chats and calls', 'Top up', null,
    'profile.buy_coins', '/wallet?tab=packages', 'live', 10,
    now(), now() + interval '30 days'
  ),
  (
    'vip_week', 'discover_header', 'vip',
    'VIP ayrıcalıkları', 'Öne çık, daha çok görün', 'VIP ol', 'YENİ',
    'VIP privileges', 'Stand out, get seen', 'Go VIP', 'NEW',
    'vip.screen', '/vip', 'draft', 20,
    now(), now() + interval '14 days'
  ),
  (
    'gift_send', 'discover_header', 'gift',
    'Hediye gönder', 'Sesini duyur, dikkat çek', 'Gönder', null,
    'Send a gift', 'Make yourself noticed', 'Send', null,
    'discover.gifts', '/wealth?tab=gifts', 'draft', 30,
    now(), now() + interval '14 days'
  )
on conflict (code) do nothing;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228530000', 'campaign_banners')
on conflict (version) do nothing;
