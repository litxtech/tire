-- Yöneticinin yaratıcı kazanç (USD) cüzdanını düzeltmesi.
--
-- İstenen: admin panelinde seçilen bir kullanıcının çekilebilir kazancı
-- değiştirilebilsin (ör. $87,00 → $90,00), gerekçe zorunlu olsun ve kullanıcı
-- bu değişikliği hesabının dilinde bildirim olarak görsün.
--
-- Neden yeni tablo + yeni RPC, neden defter satırı değil:
--   * earnings_ledger UPDATE/DELETE'e kapalı (earnings_ledger_immutable) ve
--     call_charge_id NOT NULL + UNIQUE olduğu için yönetici düzeltmesi o
--     deftere-compensating satır olarak yazılamaz (çağrı bağlantısı yoktur).
--   * earnings_wallets ise prevent_financial_mutation() kapsamı dışında ve
--     mevcut tüm akışlar bakiyeyi artımlı günceller (available_minor = ...),
--     bu yüzden burada yapılan mutlak değer değişikliği sonraki job'lar
--     tarafından ezilmez. finance_control self-test'i cüzdanı defter toplamına
--     eşitlemez; uzlaşma testleri coin tarafındadır.
--   * Düzeltmenin kendisi admin_earnings_adjustments tablosunda append-only
--     tutulur: hem idempotency anahtarı hem de para izi (önce/sonra) burada.
--     Tabloya politika yok; yalnızca SECURITY DEFINER fonksiyonları yazar.
--
-- Bildirim: admin bilgi taleplerindeki (20270228561000) kalıp yeniden
-- kullanılır — başlık/metin sunucuda alıcının profiles_private.language
-- değerine göre TR/EN üretilip notifications.data.title/.body içine yazılır,
-- push kuyruğuna aynı metin düşer. Böylece uygulama tarafında yeni çeviri
-- anahtarı gerekmez; sistem bildirimleri istemcide zaten bu alanlardan çizilir.

-- ============================================================================
-- 1) Düzeltme kaydı (idempotency + denetlenebilir para izi)
-- ============================================================================

create table if not exists public.admin_earnings_adjustments (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  target_user_id uuid not null,
  idempotency_key text not null unique,
  before_minor bigint not null,
  after_minor bigint not null,
  delta_minor bigint not null,
  currency char(3) not null default 'USD',
  reason text not null,
  created_at timestamptz not null default now(),
  constraint admin_earnings_adjustments_amounts
    check (before_minor >= 0 and after_minor >= 0),
  constraint admin_earnings_adjustments_math
    check (after_minor - before_minor = delta_minor),
  constraint admin_earnings_adjustments_currency
    check (currency = 'USD'),
  constraint admin_earnings_adjustments_reason_len
    check (char_length(reason) between 3 and 500)
);

create index if not exists admin_earnings_adjustments_target_idx
  on public.admin_earnings_adjustments (target_user_id, created_at desc);

alter table public.admin_earnings_adjustments enable row level security;

revoke all on public.admin_earnings_adjustments from public, anon, authenticated;

drop trigger if exists admin_earnings_adjustments_immutable on public.admin_earnings_adjustments;
create trigger admin_earnings_adjustments_immutable
before update or delete on public.admin_earnings_adjustments
for each row execute function public.prevent_financial_mutation();

-- ============================================================================
-- 2) Kullanıcıya yerelleştirilmiş bildirim (hesabının dilinde)
-- ============================================================================

create or replace function public.admin_earnings_notify_user(
  p_user_id uuid,
  p_adjustment_id uuid,
  p_before_minor bigint,
  p_after_minor bigint,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text;
  v_title text;
  v_body text;
  v_before text;
  v_after text;
  v_dedupe text;
  v_notification_id uuid;
begin
  if p_user_id is null or p_adjustment_id is null then
    return null;
  end if;

  v_before := '$' || to_char(coalesce(p_before_minor, 0) / 100.0, 'FM999999990.00');
  v_after := '$' || to_char(coalesce(p_after_minor, 0) / 100.0, 'FM999999990.00');

  select pp.language into v_lang
  from public.profiles_private pp
  where pp.user_id = p_user_id;
  v_lang := coalesce(nullif(v_lang, ''), 'en');

  if v_lang = 'tr' then
    v_title := 'Kazanç bakiyen güncellendi';
    v_body := 'Platform çekilebilir kazancını ' || v_before || ' → ' || v_after
      || ' olarak güncelledi. Gerekçe: ' || p_reason || '.';
  else
    v_title := 'Your earnings balance was updated';
    v_body := 'Sigo changed your withdrawable earnings from ' || v_before || ' to ' || v_after
      || '. Reason: ' || p_reason || '.';
  end if;

  v_dedupe := 'earnings_adjustment:' || p_adjustment_id::text;

  insert into public.notifications (user_id, kind, entity_type, entity_id, data)
  values (
    p_user_id,
    'system',
    'earnings_adjustment',
    p_adjustment_id,
    jsonb_build_object(
      'source', 'earnings_adjustment',
      'event', 'adjusted',
      'adjustment_id', p_adjustment_id::text,
      'title', v_title,
      'body', v_body,
      'deep_link', '/earnings/history',
      'currency', 'USD',
      'before_minor', p_before_minor,
      'after_minor', p_after_minor,
      'delta_minor', coalesce(p_after_minor, 0) - coalesce(p_before_minor, 0),
      'reason', p_reason,
      'dedupe_key', v_dedupe
    )
  )
  returning id into v_notification_id;

  -- Push yalnızca cihazı olup finans bildirimlerini kapatmamış kullanıcıya.
  if exists (
    select 1 from public.push_devices d
    where d.user_id = p_user_id and not d.disabled
  ) and public.notifications_enabled(p_user_id, 'finance') then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'system',
      v_dedupe,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object(
          'deep_link', '/earnings/history',
          'type', 'earnings_adjustment',
          'adjustment_id', p_adjustment_id::text,
          'notification_id', v_notification_id::text
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return v_notification_id;
end;
$$;

revoke all on function public.admin_earnings_notify_user(uuid, uuid, bigint, bigint, text)
  from public, anon, authenticated;

-- ============================================================================
-- 3) Yönetici RPC'si: çekilebilir kazancı mutlak değere ayarla
-- ============================================================================

create or replace function public.admin_adjust_earnings(
  p_user_id uuid,
  p_new_available_minor bigint,
  p_reason text,
  p_idempotency_key text default null
)
returns public.earnings_wallets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := (select auth.uid());
  v_wallet public.earnings_wallets;
  v_key text;
  v_before bigint;
  v_delta bigint;
  v_adjustment_id uuid;
begin
  perform public.admin_require('finance.adjust');

  if p_user_id is null or p_new_available_minor is null or p_new_available_minor < 0 then
    raise exception 'invalid_adjustment';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 or char_length(btrim(p_reason)) > 500 then
    raise exception 'invalid_adjustment';
  end if;
  if v_actor is not null and p_user_id = v_actor then
    raise exception 'cannot_modify_self';
  end if;
  if not exists (select 1 from public.profiles pr where pr.id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  v_key := nullif(btrim(coalesce(p_idempotency_key, '')), '');
  if v_key is null then
    v_key := 'admin:' || gen_random_uuid()::text;
  end if;

  perform public.ensure_finance_accounts(p_user_id);

  select * into v_wallet
  from public.earnings_wallets
  where user_id = p_user_id
  for update;

  -- Çekim talebi zaten bu parayı taahhüt etti; düzeltme taahhüdün altına
  -- inemez, aksi halde açık ödeme karşılanamaz bakiyeyle yola çıkar.
  if p_new_available_minor < v_wallet.in_transaction_minor then
    raise exception 'earnings_in_transaction';
  end if;

  v_before := v_wallet.available_minor;
  v_delta := p_new_available_minor - v_before;
  if v_delta = 0 then
    raise exception 'invalid_adjustment';
  end if;

  -- Idempotency: aynı anahtar ikinci kez uygulandığında bakiye oynamaz.
  insert into public.admin_earnings_adjustments (
    actor_id, target_user_id, idempotency_key,
    before_minor, after_minor, delta_minor, currency, reason
  )
  values (
    v_actor, p_user_id, v_key,
    v_before, p_new_available_minor, v_delta, 'USD', btrim(p_reason)
  )
  on conflict (idempotency_key) do nothing
  returning id into v_adjustment_id;

  if v_adjustment_id is null then
    select * into v_wallet
    from public.earnings_wallets
    where user_id = p_user_id;
    return v_wallet;
  end if;

  update public.earnings_wallets
  set available_minor = p_new_available_minor,
      updated_at = now()
  where user_id = p_user_id
  returning * into v_wallet;

  -- Bildirim hatası para hareketini geri almaz.
  begin
    perform public.admin_earnings_notify_user(
      p_user_id, v_adjustment_id, v_before, p_new_available_minor, btrim(p_reason)
    );
  exception when others then
    null;
  end;

  insert into public.finance_audit_log (
    actor_id, action, target_user_id, entity, entity_id, details
  )
  values (
    v_actor, 'earnings_wallet_adjusted', p_user_id, 'earnings_wallets', p_user_id,
    jsonb_build_object(
      'adjustment_id', v_adjustment_id::text,
      'idempotency_key', v_key,
      'before_minor', v_before,
      'after_minor', p_new_available_minor,
      'delta_minor', v_delta,
      'pending_minor', v_wallet.pending_minor,
      'in_transaction_minor', v_wallet.in_transaction_minor,
      'withdrawn_minor', v_wallet.withdrawn_minor,
      'reason', btrim(p_reason)
    )
  );

  perform public.admin_log(
    'earnings_wallet_adjusted', 'earnings_wallets', p_user_id::text,
    jsonb_build_object('available_minor', v_before, 'currency', 'USD'),
    jsonb_build_object(
      'available_minor', v_wallet.available_minor,
      'delta_minor', v_delta,
      'adjustment_id', v_adjustment_id::text
    ),
    btrim(p_reason)
  );

  return v_wallet;
end;
$$;

revoke all on function public.admin_adjust_earnings(uuid, bigint, text, text)
  from public, anon;
grant execute on function public.admin_adjust_earnings(uuid, bigint, text, text)
  to authenticated;

-- ============================================================================
-- 4) Yönetici RPC'si: düzeltme geçmişi (modalda gösterilir)
-- ============================================================================

create or replace function public.admin_list_earnings_adjustments(
  p_user_id uuid default null,
  p_limit integer default 10,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer;
  v_offset integer;
  v_rows jsonb;
  v_total bigint;
begin
  perform public.admin_require('earnings.view');

  v_limit := least(greatest(coalesce(p_limit, 10), 1), 50);
  v_offset := greatest(coalesce(p_offset, 0), 0);

  select count(*) into v_total
  from public.admin_earnings_adjustments ae
  where p_user_id is null or ae.target_user_id = p_user_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', ae.id,
        'target_user_id', ae.target_user_id,
        'username', pr.username,
        'actor_username', ap.username,
        'before_minor', ae.before_minor,
        'after_minor', ae.after_minor,
        'delta_minor', ae.delta_minor,
        'reason', ae.reason,
        'created_at', ae.created_at
      )
      order by ae.created_at desc, ae.id desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select *
    from public.admin_earnings_adjustments
    where p_user_id is null or target_user_id = p_user_id
    order by created_at desc, id desc
    limit v_limit offset v_offset
  ) ae
  left join public.profiles pr on pr.id = ae.target_user_id
  left join public.profiles ap on ap.id = ae.actor_id;

  return jsonb_build_object('total', v_total, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_earnings_adjustments(uuid, integer, integer)
  from public, anon;
grant execute on function public.admin_list_earnings_adjustments(uuid, integer, integer)
  to authenticated;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228640000', 'admin_earnings_adjustment')
on conflict (version) do nothing;
