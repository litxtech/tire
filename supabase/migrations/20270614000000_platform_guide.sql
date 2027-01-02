-- 20270614000000_platform_guide.sql
-- Kullanım talimatı ve komisyon tanıtım kartları.
--
-- Talimattaki ve tanıtım kartlarındaki oran/tutar bilgileri uygulamaya sabit
-- yazılmaz. Tek bir güncel kaynak sunucudur:
--   * görüşme komisyonu  : commission_rate_at(now()) (yoksa finance_settings)
--   * hediye bölüşümü    : sabit %60 platform / %40 alıcı (accrue_gift_earning)
--   * coin USD değeri    : finance_settings.usd_per_coin_micros
--   * çekim kuralları    : min/max çekim, bekleme, ödeme periyodu ve sonraki tarih
--   * görüşme fiyat aralığı, hoş geldin araması: platform_settings / welcome_call_settings
--   * görüşme içi paket komisyonları: call_package_commission_tiers (aktif)
--   * davet ödülleri     : aktif davet kampanyası (referral_active_campaign)
-- Yönetici panelinden bir değer değiştiğinde talimat ve kartlar bir sonraki
-- okumada kendiliğinden güncel hali gösterir.
--
--   * public.member_guide_reads : kullanıcı başına tek satır; tanıtım
--       kartlarının bir kez okunduğunu cihazdan bağımsız tutar (RLS açık,
--       doğrudan erişim yok; yalnızca aşağıdaki RPC'ler üzerinden).
--   * get_platform_guide() : istemci (authenticated) canlı talimat verisi.
--   * mark_platform_guide_intro_seen(p_cards_version) : istemci (authenticated)
--       tanıtım kartlarını okundu işaretler (tekrar gösterilmez).
begin;

create table if not exists public.member_guide_reads (
  user_id uuid primary key references auth.users(id) on delete cascade,
  intro_seen_at timestamptz not null default now(),
  cards_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.member_guide_reads is
  'Platform komisyon tanıtım kartlarını okuyan üyeler. Satır varsa kartlar otomatik açılmaz; kullanıcı dilerse Ayarlar üzerinden tekrar görüntüler.';

alter table public.member_guide_reads enable row level security;
revoke all on table public.member_guide_reads from public, anon, authenticated;
grant all on table public.member_guide_reads to service_role;

create or replace function public.get_platform_guide()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_fin public.finance_settings;
  v_ps public.platform_settings;
  v_welcome public.welcome_call_settings;
  v_campaign public.referral_campaigns;
  v_call_commission integer;
  v_tiers jsonb;
begin
  select * into v_fin from public.finance_settings where id = 1;
  select * into v_ps from public.platform_settings where id = 1;
  select * into v_welcome from public.welcome_call_settings order by id desc limit 1;

  -- Görüşme komisyonu geçmişten gelen oranla hesaplanır; geçmiş boşsa ayardaki oran.
  v_call_commission := coalesce(public.commission_rate_at(now()), v_fin.commission_rate_bps, 0);
  v_call_commission := least(greatest(v_call_commission, 0), 10000);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'code', t.package_code,
        'name', coalesce(cp.name, t.package_code),
        'commission_minor', t.commission_minor
      )
      order by cp.sort_order nulls last, cp.price_minor nulls last, t.package_code
    ),
    '[]'::jsonb
  )
  into v_tiers
  from public.call_package_commission_tiers t
  left join public.coin_packages cp on cp.code = t.package_code
  where t.active
    and t.commission_minor > 0;

  select * into v_campaign from public.referral_active_campaign();

  return jsonb_build_object(
    'call_commission_bps', v_call_commission,
    'creator_share_bps', greatest(10000 - v_call_commission, 0),
    -- Hediye bölüşümü accrue_gift_earning içinde sabittir: alıcı %40, platform %60.
    'gift_commission_bps', 6000,
    'gift_recipient_bps', 4000,
    'usd_per_coin_micros', coalesce(v_fin.usd_per_coin_micros, 0),
    'min_withdrawal_minor', v_fin.min_withdrawal_minor,
    'max_withdrawal_minor', v_fin.max_withdrawal_minor,
    'earnings_hold_hours', coalesce(v_fin.earnings_hold_hours, 0),
    'payout_cadence', coalesce(v_fin.payout_cadence, 'weekly'),
    'payout_weekday', v_fin.payout_weekday,
    'payout_batch_day', v_fin.payout_batch_day,
    'next_payout_date', to_char(public.finance_next_payout_date(), 'YYYY-MM-DD'),
    'membership_days_required', 7,
    'min_call_price', coalesce(v_ps.min_call_price, 20)::integer,
    'max_call_price', coalesce(v_ps.max_call_price, 70)::integer,
    'welcome_call_enabled', coalesce(v_welcome.enabled, false),
    'welcome_free_minutes', coalesce(v_welcome.free_minutes, 0),
    'crypto_payouts_enabled', coalesce(v_fin.crypto_payouts_enabled, false),
    'crypto_assets', coalesce(to_jsonb(v_fin.crypto_assets), '[]'::jsonb),
    'crypto_networks', coalesce(to_jsonb(v_fin.crypto_networks), '[]'::jsonb),
    'referral', case
      when v_campaign.id is null then null
      else public.referral_public_campaign(v_campaign)
    end,
    'package_commission_tiers', v_tiers,
    'intro_cards_version', 1,
    'intro_seen', (
      v_uid is not null
      and exists (select 1 from public.member_guide_reads r where r.user_id = v_uid)
    ),
    'updated_at', v_fin.updated_at
  );
end;
$$;

comment on function public.get_platform_guide() is
  'Kullanım talimatı ve komisyon tanıtım kartları için canlı oran/kural özeti (authenticated).';

alter function public.get_platform_guide() owner to postgres;
revoke all on function public.get_platform_guide() from public, anon;
grant execute on function public.get_platform_guide() to authenticated, service_role;

create or replace function public.mark_platform_guide_intro_seen(p_cards_version integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_version integer := greatest(coalesce(p_cards_version, 1), 1);
  v_seen_at timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  insert into public.member_guide_reads (
    user_id, intro_seen_at, cards_version, created_at, updated_at
  ) values (
    v_uid, now(), v_version, now(), now()
  )
  on conflict (user_id) do update
    set intro_seen_at = coalesce(public.member_guide_reads.intro_seen_at, now()),
        cards_version = greatest(public.member_guide_reads.cards_version, excluded.cards_version),
        updated_at = now()
  returning intro_seen_at into v_seen_at;

  return jsonb_build_object(
    'seen', true,
    'seen_at', v_seen_at,
    'cards_version', v_version
  );
end;
$$;

comment on function public.mark_platform_guide_intro_seen(integer) is
  'Komisyon tanıtım kartlarını okuyan kullanıcıyı kaydeder; kartlar bir daha otomatik açılmaz.';

alter function public.mark_platform_guide_intro_seen(integer) owner to postgres;
revoke all on function public.mark_platform_guide_intro_seen(integer) from public, anon;
grant execute on function public.mark_platform_guide_intro_seen(integer) to authenticated, service_role;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270614000000', 'platform_guide')
on conflict (version) do update set name = excluded.name;

commit;
