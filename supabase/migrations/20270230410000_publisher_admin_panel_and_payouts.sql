-- =============================================================================
-- 20270230410000_publisher_admin_panel_and_payouts.sql
--
-- Talebin ikinci yarısı: "admin panelinde yeni alan açılacak: Sigo Yayıncıları.
-- Bir yayıncıya girildiğinde tüm bilgiler olacak. Ödeme yapıldığında ödeme
-- hesabı sıfırlanır, kaç [lira/dolar] gönderildiği bildirimi gelir, kullanıcı
-- 'evet geldi, gördüm' diye onaylar; itiraz/doğrulama da yapılabilir."
--
-- PARA HAREKETİ YENİDEN İCAT EDİLMEDİ
--   * Yayıncının parası zaten earnings_wallets'ta duruyor (çağrı kazançları).
--     Yeni bir "yayıncı cüzdanı" tablosu açılsaydı iki ayrı bakiye gerçekliği
--     olurdu; bu yüzden ödeme, mevcut çekim rayı üzerinden kapanır:
--       available -> in_transaction -> withdrawn
--     ve kayıt withdrawal_requests + withdrawal_events + finance_audit_log
--     satırlarıdır. admin_publisher_pay bu işi admin adına yapan tek kapıdır;
--     çekim durum makinesini yönetmek için mevcut admin_transition_withdrawal
--     fonksiyonunu çağırır (kod kopyalanmaz, geçişler oradan geçer).
--   * Sonuç: ödeme tamamlandığında kullanıcının çekilebilir bakiyesi (ödeme
--     hesabı) sıfırlanır. Kalan tutar kadar ödeme yapıldıysa sadece o kısım
--     düşer.
--   * publisher_payouts yalnız MAKBUZ katmanıdır: ne gönderildi, hangi adrese
--     (maskeli), reference/tx hash, kullanıcı aldı mı, itiraz etti mi.
--
-- Onay (publisher_payout_status): sent -> acknowledged | disputed -> resolved.
-- 'void' gibi bir iptal yolu YOK; yanlış ödeme düzeltmesi mevcut
-- admin_adjust_earnings ile yapılır, böylece defter tek yerde kalır.
--
-- Bu göç de 20270230400000 gibi yalnız EKLEMELİDİR: mevcut fonksiyonların
-- hiçbiri yeniden tanımlanmaz (canlı tanım kuralı bu yüzden işlem görmez).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) Yetkiler
-- ---------------------------------------------------------------------------
insert into public.admin_permissions_catalog (permission, description)
values
  ('publishers.view', 'Sigo yayıncıları listesi, başvuru ve makbuz görüntüleme'),
  ('publishers.manage', 'Yayıncı başvurularını inceleme, onaylama ve geri alma'),
  ('publishers.finance', 'Yayıncı ödemesi gönderme ve makbuz onayı kapatma')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
select 'super_admin'::public.admin_role, permission
from public.admin_permissions_catalog
where permission like 'publishers.%'
on conflict do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('admin', 'publishers.view'),
  ('admin', 'publishers.manage'),
  ('finance', 'publishers.view'),
  ('finance', 'publishers.finance'),
  ('support', 'publishers.view')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2) Makbuz durumu ve tablosu
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.publisher_payout_status as enum (
    'sent', 'acknowledged', 'disputed', 'resolved'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.publisher_payouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  application_id uuid references public.publisher_applications (id) on delete set null,
  withdrawal_id uuid unique references public.withdrawal_requests (id) on delete restrict,
  amount_minor integer not null check (amount_minor > 0),
  currency char(3) not null default 'USD' check (currency = 'USD'),
  payout_asset text check (payout_asset is null or payout_asset in ('usdt', 'usdc')),
  payout_network text check (payout_network is null or payout_network in ('tron', 'ethereum', 'polygon')),
  payout_address_masked text,
  reference text check (reference is null or char_length(reference) between 3 and 200),
  status public.publisher_payout_status not null default 'sent',
  note text check (note is null or char_length(note) <= 400),
  sent_by uuid references auth.users (id) on delete set null,
  sent_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  dispute_reason text check (dispute_reason is null or char_length(dispute_reason) between 3 and 400),
  disputed_at timestamptz,
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 400)
);

create index if not exists publisher_payouts_user_sent_idx
  on public.publisher_payouts (user_id, sent_at desc);
create index if not exists publisher_payouts_status_idx
  on public.publisher_payouts (status, sent_at desc);

alter table public.publisher_payouts enable row level security;
revoke all on public.publisher_payouts from public, anon, authenticated;
grant select, insert, update on public.publisher_payouts to service_role;

comment on table public.publisher_payouts is
  'Yayıncı ödeme makbuzları: gönderilen tutar, maskeli hedef, kullanıcı aldı/itiraz etti durumu.';

-- ---------------------------------------------------------------------------
-- 3) Bildirim yardımcıları (agency_notify kalıbı; tür 'system', kaynak 'publisher')
--    push_queue.kind serbest metindir, notifications.kind CHECK'ine dokunulmaz.
--    Metin, alıcının profil diline göre seçilir: p_title/p_body Türkçe,
--    p_title_en/p_body_en İngilizce karşılığıdır (finans bildirim kalıbı).
--    Yöneticinin serbest notu yalnız Türkçe geldiği için çeviri istenmezse
--    parametre boş bırakılır ve mevcut metin her dilde aynen kullanılır.
-- ---------------------------------------------------------------------------
create or replace function public.publisher_notify(
  p_user_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_data jsonb default '{}'::jsonb,
  p_dedupe text default null,
  p_title_en text default null,
  p_body_en text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text;
  v_title text;
  v_body text;
begin
  if p_user_id is null then
    return;
  end if;

  select pp.language into v_lang from public.profiles_private pp where pp.user_id = p_user_id;
  v_lang := coalesce(nullif(v_lang, ''), 'en');

  if left(v_lang, 2) = 'tr' then
    v_title := p_title;
    v_body := p_body;
  else
    v_title := coalesce(p_title_en, p_title);
    v_body := coalesce(p_body_en, p_body);
  end if;

  insert into public.notifications (user_id, kind, data)
  values (
    p_user_id,
    'system',
    jsonb_build_object(
      'source', 'publisher',
      'publisher_kind', p_kind,
      'title', v_title,
      'body', v_body
    ) || coalesce(p_data, '{}'::jsonb)
  );

  begin
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'publisher',
      coalesce(p_dedupe, 'publisher:' || gen_random_uuid()::text),
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object('kind', p_kind) || coalesce(p_data, '{}'::jsonb)
      )
    );
  exception when unique_violation then
    null;
  end;
end;
$$;

revoke all on function public.publisher_notify(uuid, text, text, text, jsonb, text, text, text) from public;

create or replace function public.publisher_notify_admins(
  p_kind text,
  p_title text,
  p_body text,
  p_data jsonb default '{}'::jsonb,
  p_title_en text default null,
  p_body_en text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin uuid;
begin
  for v_admin in
    select am.user_id from public.admin_members am where am.active
  loop
    perform public.publisher_notify(
      v_admin, p_kind, p_title, p_body, p_data, null, p_title_en, p_body_en
    );
  end loop;
end;
$$;

revoke all on function public.publisher_notify_admins(text, text, text, jsonb, text, text) from public;

-- Tutar metni: "$12.34" (minor -> iki ondalıklı USD).
create or replace function public.publisher_money_text(p_minor bigint)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select '$' || to_char(p_minor / 100.0, 'FM999999990.00');
$$;

revoke all on function public.publisher_money_text(bigint) from public;

-- ---------------------------------------------------------------------------
-- 4) Kullanıcı tarafı: kendi makbuzları + aldım/itiraz
-- ---------------------------------------------------------------------------
create or replace function public.publisher_payouts_mine()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rows jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', pp.id,
           'amount_minor', pp.amount_minor,
           'currency', pp.currency,
           'asset', pp.payout_asset,
           'network', pp.payout_network,
           'address_masked', pp.payout_address_masked,
           'reference', pp.reference,
           'status', pp.status::text,
           'note', pp.note,
           'sent_at', pp.sent_at,
           'acknowledged_at', pp.acknowledged_at,
           'disputed_at', pp.disputed_at,
           'dispute_reason', pp.dispute_reason,
           'resolved_at', pp.resolved_at,
           'resolution_note', pp.resolution_note
         ) order by pp.sent_at desc), '[]'::jsonb)
    into v_rows
    from public.publisher_payouts pp
   where pp.user_id = v_uid;

  return jsonb_build_object(
    'payouts', v_rows,
    'total_paid_minor', coalesce((
      select sum(pp.amount_minor)::bigint from public.publisher_payouts pp
       where pp.user_id = v_uid and pp.status <> 'disputed'
    ), 0),
    'awaiting_confirm', coalesce((
      select count(*)::int from public.publisher_payouts pp
       where pp.user_id = v_uid and pp.status = 'sent'
    ), 0)
  );
end;
$$;

revoke all on function public.publisher_payouts_mine() from public;
grant execute on function public.publisher_payouts_mine() to authenticated;

create or replace function public.publisher_payout_acknowledge(p_payout_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_payout public.publisher_payouts;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_payout from public.publisher_payouts where id = p_payout_id;
  if not found or v_payout.user_id <> v_uid then
    raise exception 'payout_not_found' using errcode = 'P0002';
  end if;
  if v_payout.status not in ('sent', 'disputed') then
    raise exception 'payout_already_confirmed' using errcode = '22023';
  end if;

  update public.publisher_payouts
     set status = 'acknowledged',
         acknowledged_at = now(),
         dispute_reason = null,
         disputed_at = null
   where id = v_payout.id
   returning * into v_payout;

  perform public.publisher_notify_admins(
    'payout_confirmed',
    'Yayıncı ödemeyi onayladı',
    'Bir yayıncı gönderilen ödemenin hesabına ulaştığını doğruladı.',
    jsonb_build_object('payout_id', v_payout.id, 'amount_minor', v_payout.amount_minor)
  );

  return jsonb_build_object('id', v_payout.id, 'status', v_payout.status::text);
end;
$$;

revoke all on function public.publisher_payout_acknowledge(uuid) from public;
grant execute on function public.publisher_payout_acknowledge(uuid) to authenticated;

create or replace function public.publisher_payout_dispute(p_payout_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_payout public.publisher_payouts;
  v_name text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  v_reason := left(v_reason, 400);

  select * into v_payout from public.publisher_payouts where id = p_payout_id;
  if not found or v_payout.user_id <> v_uid then
    raise exception 'payout_not_found' using errcode = 'P0002';
  end if;
  if v_payout.status = 'resolved' then
    raise exception 'payout_closed' using errcode = '22023';
  end if;

  update public.publisher_payouts
     set status = 'disputed',
         dispute_reason = v_reason,
         disputed_at = now()
   where id = v_payout.id
   returning * into v_payout;

  select coalesce(p.first_name, p.username, 'Yayıncı') into v_name
    from public.profiles p where p.id = v_payout.user_id;

  perform public.publisher_notify_admins(
    'payout_disputed',
    'Yayıncı ödemeye itiraz etti',
    v_name || ' gönderilen ödemenin ulaşmadığını bildiriyor: ' || left(v_reason, 160),
    jsonb_build_object('payout_id', v_payout.id, 'amount_minor', v_payout.amount_minor)
  );

  return jsonb_build_object('id', v_payout.id, 'status', v_payout.status::text);
end;
$$;

revoke all on function public.publisher_payout_dispute(uuid, text) from public;
grant execute on function public.publisher_payout_dispute(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Yönetici: liste
-- ---------------------------------------------------------------------------
create or replace function public.admin_publishers(
  p_status text default null,
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
  v_rows jsonb;
  v_total integer;
begin
  perform public.admin_require('publishers.view');

  select count(*) into v_total
    from public.publisher_applications pa
    join public.profiles p on p.id = pa.user_id
   where (v_status is null or pa.status::text = v_status)
     and (v_q is null
          or p.username ilike '%' || v_q || '%'
          or coalesce(p.first_name, '') ilike '%' || v_q || '%'
          or coalesce(pa.contact_email, '') ilike '%' || v_q || '%');

  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.submitted_at desc nulls last), '[]'::jsonb)
    into v_rows
    from (
      select pa.id as application_id,
             pa.user_id,
             p.username,
             coalesce(p.first_name, p.username) as display_name,
             p.avatar_url,
             pa.status::text as status,
             pa.country_code,
             pa.contact_email,
             pa.payout_asset,
             pa.payout_network,
             pa.payout_address_masked,
             pa.submitted_at,
             pa.reviewed_at,
             pa.decision_note,
             (select count(*)::int from public.publisher_photos ph
               where ph.application_id = pa.id) as photo_count,
             coalesce(ew.available_minor, 0)::bigint as available_minor,
             coalesce(ew.pending_minor, 0)::bigint as pending_minor,
             coalesce(ew.withdrawn_minor, 0)::bigint as withdrawn_minor,
             (select count(*)::int from public.publisher_payouts pp
               where pp.user_id = pa.user_id and pp.status = 'sent') as awaiting_confirm,
             (select count(*)::int from public.publisher_payouts pp
               where pp.user_id = pa.user_id and pp.status = 'disputed') as disputed,
             (select coalesce(sum(pp.amount_minor), 0)::bigint
                from public.publisher_payouts pp
               where pp.user_id = pa.user_id) as lifetime_paid_minor
        from public.publisher_applications pa
        join public.profiles p on p.id = pa.user_id
        left join public.earnings_wallets ew on ew.user_id = pa.user_id
       where (v_status is null or pa.status::text = v_status)
         and (v_q is null
              or p.username ilike '%' || v_q || '%'
              or coalesce(p.first_name, '') ilike '%' || v_q || '%'
              or coalesce(pa.contact_email, '') ilike '%' || v_q || '%')
       order by pa.submitted_at desc nulls last
       limit v_limit offset v_offset
    ) x;

  return jsonb_build_object('rows', v_rows, 'total', v_total,
                            'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.admin_publishers(text, text, integer, integer) from public;
grant execute on function public.admin_publishers(text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Yönetici: tek yayıncının tüm bilgileri
-- ---------------------------------------------------------------------------
create or replace function public.admin_publisher_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_app public.publisher_applications;
  v_profile jsonb;
  v_private jsonb;
  v_photos jsonb;
  v_payouts jsonb;
  v_wallet jsonb;
  v_stats jsonb;
  v_agency jsonb;
  v_kyc jsonb;
begin
  perform public.admin_require('publishers.view');
  if p_user_id is null then
    raise exception 'invalid_user_id' using errcode = '22023';
  end if;

  select * into v_app
    from public.publisher_applications
   where user_id = p_user_id
   order by (status = 'approved') desc, created_at desc
   limit 1;
  if v_app.id is null then
    raise exception 'application_not_found' using errcode = 'P0002';
  end if;

  select to_jsonb(p) - 'date_of_birth' - 'phone' into v_profile
    from public.profiles p where p.id = p_user_id;

  select jsonb_build_object('status', pp.status::text, 'role', pp.role::text,
                            'language', pp.language, 'created_at', pp.created_at)
    into v_private
    from public.profiles_private pp where pp.user_id = p_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', ph.id,
           'storage_path', ph.storage_path,
           'mime_type', ph.mime_type,
           'size_bytes', ph.size_bytes,
           'ordinal', ph.ordinal,
           'review_status', ph.review_status,
           'review_note', ph.review_note
         ) order by ph.ordinal), '[]'::jsonb)
    into v_photos
    from public.publisher_photos ph
   where ph.application_id = v_app.id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', pp.id,
           'amount_minor', pp.amount_minor,
           'currency', pp.currency,
           'asset', pp.payout_asset,
           'network', pp.payout_network,
           'address_masked', pp.payout_address_masked,
           'reference', pp.reference,
           'status', pp.status::text,
           'note', pp.note,
           'sent_at', pp.sent_at,
           'acknowledged_at', pp.acknowledged_at,
           'disputed_at', pp.disputed_at,
           'dispute_reason', pp.dispute_reason,
           'resolved_at', pp.resolved_at,
           'resolution_note', pp.resolution_note,
           'withdrawal_id', pp.withdrawal_id
         ) order by pp.sent_at desc), '[]'::jsonb)
    into v_payouts
    from public.publisher_payouts pp
   where pp.user_id = p_user_id;

  select to_jsonb(ew) into v_wallet from public.earnings_wallets ew where ew.user_id = p_user_id;

  select jsonb_build_object(
    'minutes_30d', coalesce((
      select (sum(c.billed_seconds) / 60)::bigint from public.calls c
       where c.callee_id = p_user_id
         and c.ended_at >= now() - interval '30 days'
         and coalesce(c.billed_seconds, 0) > 0), 0),
    'calls_30d', coalesce((
      select count(*)::int from public.calls c
       where c.callee_id = p_user_id
         and c.ended_at >= now() - interval '30 days'), 0),
    'coins_30d', coalesce((
      select sum(el.gross_coins)::bigint from public.earnings_ledger el
       where el.user_id = p_user_id
         and el.created_at >= now() - interval '30 days'
         and el.status in ('pending', 'available', 'paid')), 0),
    'answered_30d', coalesce((
      select count(*)::int from public.calls c
       where c.callee_id = p_user_id
         and c.status = 'ended'
         and c.ended_at >= now() - interval '30 days'), 0),
    'answer_rate_30d', coalesce((
      select round((count(*) filter (where c.status = 'ended')::numeric
                    / nullif(count(*), 0) * 100))::int
        from public.calls c
       where c.callee_id = p_user_id
         and c.created_at >= now() - interval '30 days'), 0)
  ) into v_stats;

  select coalesce(jsonb_agg(jsonb_build_object(
           'agency_id', cm.agency_id,
           'agency_name', a.name,
           'creator_status', cm.creator_status::text
         )), '[]'::jsonb)
    into v_agency
    from public.agency_creator_memberships cm
    join public.agencies a on a.id = cm.agency_id
   where cm.creator_user_id = p_user_id
     and cm.creator_status = 'active';

  select jsonb_build_object('status', kv.status::text, 'reviewed_at', kv.reviewed_at)
    into v_kyc
    from public.kyc_verifications kv where kv.user_id = p_user_id;

  return jsonb_build_object(
    'user_id', p_user_id,
    'profile', v_profile,
    'account', v_private,
    'kyc', v_kyc,
    'agencies', v_agency,
    'wallet', v_wallet,
    'stats', v_stats,
    'application', jsonb_build_object(
      'id', v_app.id,
      'status', v_app.status::text,
      'country_code', v_app.country_code,
      'contact_email', v_app.contact_email,
      'payout_asset', v_app.payout_asset,
      'payout_network', v_app.payout_network,
      'payout_address', case
        when public.agency_is_platform_admin((select auth.uid())) then v_app.payout_address
        else v_app.payout_address_masked
      end,
      'payout_address_masked', v_app.payout_address_masked,
      'about', v_app.about,
      'condition_version', v_app.condition_version,
      'accepted_conditions', to_jsonb(v_app.accepted_conditions),
      'submitted_at', v_app.submitted_at,
      'reviewed_at', v_app.reviewed_at,
      'decision_note', v_app.decision_note
    ),
    'conditions', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'code', c.code, 'text_tr', c.body_tr, 'text_en', c.body_en,
               'required', c.required) order by c.ordinal), '[]'::jsonb)
        from public.publisher_conditions c
       where c.version = v_app.condition_version
    ),
    'photos', v_photos,
    'payouts', v_payouts
  );
end;
$$;

revoke all on function public.admin_publisher_detail(uuid) from public;
grant execute on function public.admin_publisher_detail(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Yönetici: başvuru kararı
-- ---------------------------------------------------------------------------
create or replace function public.admin_review_publisher(
  p_user_id uuid,
  p_action text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
  v_app public.publisher_applications;
  v_method public.payout_methods;
  v_name text;
  v_has_default boolean;
  v_before text;
  v_title text;
  v_body text;
  v_title_en text;
  v_body_en text;
begin
  perform public.admin_require('publishers.manage');
  if p_user_id is null then
    raise exception 'invalid_user_id' using errcode = '22023';
  end if;
  if v_action not in ('under_review', 'approve', 'reject', 'revoke') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  if v_action in ('reject', 'revoke') and v_note is null then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select * into v_app
    from public.publisher_applications
   where user_id = p_user_id
   order by (status = 'approved') desc, created_at desc
   limit 1;
  if v_app.id is null then
    raise exception 'application_not_found' using errcode = 'P0002';
  end if;
  v_before := v_app.status::text;

  select coalesce(p.first_name, p.username, 'Yayıncı') into v_name
    from public.profiles p where p.id = p_user_id;

  if v_action = 'under_review' then
    if v_app.status not in ('submitted', 'under_review') then
      raise exception 'invalid_state_transition' using errcode = '22023';
    end if;
    update public.publisher_applications
       set status = 'under_review', reviewed_by = v_uid, reviewed_at = now(),
           decision_note = v_note
     where id = v_app.id returning * into v_app;
    v_title := 'Yayıncılık başvurun inceleniyor';
    v_body := 'Başvurun yöneticiler tarafından incelenmeye alındı. Sonuç burada bildirilecek.';
    v_title_en := 'Your publisher application is under review';
    v_body_en := 'Our team started reviewing your application. We will announce the result here.';
  elsif v_action = 'approve' then
    if v_app.status not in ('submitted', 'under_review') then
      raise exception 'invalid_state_transition' using errcode = '22023';
    end if;
    if v_app.payout_address is null or v_app.payout_address = 'REDACTED' then
      raise exception 'payout_address_missing' using errcode = '22023';
    end if;
    if not public.is_valid_crypto_address(v_app.payout_asset, v_app.payout_network, v_app.payout_address) then
      raise exception 'invalid_wallet_address' using errcode = '22023';
    end if;

    -- Onay = ödeme kanıtının payout_methods'a işlenmesi. Çekim makinesi
    -- payout_method_id istediği için kanal burada açılır; adres aynı kişi ve
    -- ağ için zaten varsa yeniden kullanılır.
    select * into v_method
      from public.payout_methods pm
     where pm.user_id = p_user_id
       and pm.method = 'crypto'
       and pm.active
       and coalesce(pm.network, '') = coalesce(v_app.payout_network, '')
       and coalesce(pm.address, '') = v_app.payout_address
     limit 1;

    if v_method.id is null then
      select exists (
        select 1 from public.payout_methods pm
         where pm.user_id = p_user_id and pm.is_default and pm.active
      ) into v_has_default;

      insert into public.payout_methods (
        user_id, method, account_holder, bank_country, currency,
        is_default, active, asset, network, address, address_last4, confirmed_at
      )
      values (
        p_user_id, 'crypto',
        -- payout_methods.account_holder 2..120 karakter ister; kısa profil
        -- adlarında varsayılana düşülür.
        case when char_length(coalesce(btrim(v_name), '')) >= 2
             then left(btrim(v_name), 120) else 'Sigo Yayinci' end,
        v_app.country_code, 'USD',
        not coalesce(v_has_default, false), true,
        v_app.payout_asset, v_app.payout_network, v_app.payout_address,
        right(v_app.payout_address, 4), now()
      )
      returning * into v_method;
    elsif not v_method.active then
      update public.payout_methods set active = true, confirmed_at = now()
       where id = v_method.id returning * into v_method;
    end if;

    update public.publisher_applications
       set status = 'approved', reviewed_by = v_uid, reviewed_at = now(),
           decision_note = v_note
     where id = v_app.id returning * into v_app;

    v_title := 'Yayıncılığın onaylandı';
    v_body := 'Tebrikler ' || v_name || ', Sigo yayıncılığı başvurun onaylandı. Kazançların panel üzerinden ödenecek.';
    v_title_en := 'You are a Sigo publisher now';
    v_body_en := 'Congratulations ' || v_name || ', your publisher application was approved. Your earnings will be paid out from the panel.';
  elsif v_action = 'reject' then
    if v_app.status not in ('submitted', 'under_review') then
      raise exception 'invalid_state_transition' using errcode = '22023';
    end if;
    update public.publisher_applications
       set status = 'rejected', reviewed_by = v_uid, reviewed_at = now(),
           decision_note = v_note
     where id = v_app.id returning * into v_app;
    v_title := 'Yayıncılık başvurun reddedildi';
    v_body := left(coalesce(v_note, 'Başvurunuz şu an uygun bulunmadı.'), 240);
    v_title_en := 'Your publisher application was rejected';
    v_body_en := left(coalesce(v_note, 'Your application is not eligible right now.'), 240);
  else
    if v_app.status <> 'approved' then
      raise exception 'invalid_state_transition' using errcode = '22023';
    end if;
    update public.publisher_applications
       set status = 'rejected', reviewed_by = v_uid, reviewed_at = now(),
           decision_note = v_note
     where id = v_app.id returning * into v_app;
    v_title := 'Yayıncılığın sonlandırıldı';
    v_body := left(coalesce(v_note, 'Yayıncılık hesabın kapatıldı.'), 240);
    v_title_en := 'Your publisher status ended';
    v_body_en := left(coalesce(v_note, 'Your publisher account was closed.'), 240);
  end if;

  perform public.publisher_notify(
    p_user_id,
    'application_' || v_action,
    v_title,
    v_body,
    jsonb_build_object('application_id', v_app.id, 'deep_link', '/publisher'),
    'publisher:' || v_app.id::text || ':' || v_app.status::text,
    v_title_en,
    v_body_en
  );

  perform public.admin_log(
    'publisher_' || v_action, 'publisher_applications', v_app.id::text,
    jsonb_build_object('status', v_before),
    jsonb_build_object('status', v_app.status::text, 'payout_method_id', v_method.id),
    v_note
  );

  return jsonb_build_object(
    'application_id', v_app.id,
    'status', v_app.status::text,
    'payout_method_id', v_method.id
  );
end;
$$;

revoke all on function public.admin_review_publisher(uuid, text, text) from public;
grant execute on function public.admin_review_publisher(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Yönetici: ödeme gönderme (mevcut çekim rayını kullanır)
-- ---------------------------------------------------------------------------
create or replace function public.admin_publisher_pay(
  p_user_id uuid,
  p_amount_minor integer default null,
  p_reference text default null,
  p_note text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_amount integer;
  v_ref text := nullif(left(btrim(coalesce(p_reference, '')), 200), '');
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 400), '');
  v_app public.publisher_applications;
  v_method public.payout_methods;
  v_wallet public.earnings_wallets;
  v_req public.withdrawal_requests;
  v_payout public.publisher_payouts;
  v_name text;
  v_existing uuid;
begin
  perform public.admin_require('publishers.finance');
  perform public.admin_require('withdrawals.manage');

  if p_user_id is null then
    raise exception 'invalid_user_id' using errcode = '22023';
  end if;
  if v_ref is null or char_length(v_ref) < 3 then
    raise exception 'provider_reference_required' using errcode = '22023';
  end if;

  -- Tekrar eden istek aynı idempotency anahtarıyla gelirse ikinci ödeme olmaz.
  if p_idempotency_key is not null then
    select pp.id into v_existing
      from public.publisher_payouts pp
      join public.withdrawal_events we on we.withdrawal_id = pp.withdrawal_id
     where we.idempotency_key = p_idempotency_key;
    if v_existing is not null then
      select * into v_payout from public.publisher_payouts where id = v_existing;
      return jsonb_build_object(
        'payout_id', v_payout.id, 'withdrawal_id', v_payout.withdrawal_id,
        'amount_minor', v_payout.amount_minor, 'status', v_payout.status::text,
        'deduplicated', true
      );
    end if;
  end if;

  select * into v_app
    from public.publisher_applications
   where user_id = p_user_id
   order by (status = 'approved') desc, created_at desc
   limit 1;
  if v_app.id is null then
    raise exception 'application_not_found' using errcode = 'P0002';
  end if;
  if v_app.status <> 'approved' then
    raise exception 'publisher_not_approved' using errcode = '42501';
  end if;

  select * into v_wallet from public.earnings_wallets where user_id = p_user_id for update;
  if v_wallet.user_id is null or coalesce(v_wallet.available_minor, 0) <= 0 then
    raise exception 'no_payout_balance' using errcode = '22023';
  end if;

  -- Tutar verilmezse "hesabı sıfırla": çekilebilir bakiyenin tamamı ödenir.
  v_amount := coalesce(p_amount_minor, v_wallet.available_minor::integer);
  if v_amount <= 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if v_amount > v_wallet.available_minor then
    raise exception 'insufficient_available' using errcode = '22023';
  end if;

  select * into v_method
    from public.payout_methods pm
   where pm.user_id = p_user_id and pm.method = 'crypto' and pm.active
   order by pm.confirmed_at desc nulls last, pm.created_at desc
   limit 1;
  if v_method.id is null then
    raise exception 'payout_method_missing' using errcode = '22023';
  end if;

  -- 1) Bakiye bloke edilir (create_withdrawal_request ile aynı muhasebe).
  update public.earnings_wallets
     set available_minor = available_minor - v_amount,
         in_transaction_minor = in_transaction_minor + v_amount,
         updated_at = now()
   where user_id = p_user_id;

  -- 2) Çekim kaydı açılır: snapshot hedef adresi dondurur.
  insert into public.withdrawal_requests (
    user_id, amount_minor, currency, status, payout_method_id, payout_snapshot,
    client_reference, provider
  )
  values (
    p_user_id, v_amount, 'USD', 'pending', v_method.id,
    jsonb_build_object(
      'method', 'crypto',
      'asset', v_method.asset,
      'network', v_method.network,
      'address', v_method.address,
      'address_masked', public.crypto_address_mask(v_method.address),
      'account_holder', v_method.account_holder,
      'country', v_method.bank_country,
      'source', 'publisher_panel'
    ),
    'pub-' || replace(gen_random_uuid()::text, '-', ''),
    (select fs.payout_provider from public.finance_settings fs where fs.id = 1)
  )
  returning * into v_req;

  insert into public.withdrawal_events (withdrawal_id, user_id, event_type, status, actor_id, reason)
  values (v_req.id, p_user_id, 'admin_publisher_created', 'pending', v_uid, v_note);

  -- 3) Durum makinesi mevcut fonksiyondan geçer: approved -> processing ->
  --    completed. completed adımında in_transaction -> withdrawn taşınır, yani
  --    kullanıcının ödeme hesabı (çekilebilir bakiye) ödenen kadar sıfırlanır.
  perform public.admin_transition_withdrawal(v_req.id, 'approved', 'Yayıncı ödemesi (panel)', null, null);
  perform public.admin_transition_withdrawal(v_req.id, 'processing', null, null, null);
  perform public.admin_transition_withdrawal(v_req.id, 'completed', null, v_ref, p_idempotency_key);

  -- 4) Makbuz katmanı.
  insert into public.publisher_payouts (
    user_id, application_id, withdrawal_id, amount_minor, currency,
    payout_asset, payout_network, payout_address_masked, reference, status, note, sent_by
  )
  values (
    p_user_id, v_app.id, v_req.id, v_amount, 'USD',
    v_method.asset, v_method.network, public.crypto_address_mask(v_method.address),
    v_ref, 'sent', v_note, v_uid
  )
  returning * into v_payout;

  select coalesce(p.first_name, p.username, 'Yayıncı') into v_name
    from public.profiles p where p.id = p_user_id;

  -- 5) Bildirim: "ne kadar gönderildi" + "geldi, gördüm" onayı.
  perform public.publisher_notify(
    p_user_id,
    'payout_sent',
    'Yayıncı ödemen gönderildi',
    public.publisher_money_text(v_amount) || ' tutarındaki ödemen '
      || coalesce(v_method.network, 'cüzdan') || ' cüzdanına gönderildi. '
      || 'Hesabına ulaştıysa "Geldi, gördüm" ile onayla; ulaşmadıysa itiraz edebilirsin.',
    jsonb_build_object(
      'amount_minor', v_amount,
      'amount_text', public.publisher_money_text(v_amount),
      'payout_id', v_payout.id,
      'deep_link', '/publisher/payouts'
    ),
    'publisher-payout:' || v_payout.id::text,
    'Your publisher payout was sent',
    public.publisher_money_text(v_amount) || ' was sent to your '
      || coalesce(v_method.network, 'wallet') || ' wallet. Confirm with "It arrived" '
      || 'once you see it; if it did not arrive you can raise a dispute.'
  );

  perform public.publisher_notify_admins(
    'payout_sent',
    'Yayıncı ödemesi gönderildi',
    v_name || ' için ' || public.publisher_money_text(v_amount) || ' ödeme gönderildi (ref: ' || left(v_ref, 40) || ').',
    jsonb_build_object('payout_id', v_payout.id, 'amount_minor', v_amount)
  );

  perform public.admin_log(
    'publisher_payout_sent', 'publisher_payouts', v_payout.id::text,
    jsonb_build_object('available_minor', v_wallet.available_minor),
    jsonb_build_object('amount_minor', v_amount, 'withdrawal_id', v_req.id, 'reference', v_ref),
    v_note
  );

  return jsonb_build_object(
    'payout_id', v_payout.id,
    'withdrawal_id', v_req.id,
    'amount_minor', v_amount,
    'remaining_available_minor', (
      select coalesce(ew.available_minor, 0)::bigint from public.earnings_wallets ew
       where ew.user_id = p_user_id
    ),
    'status', v_payout.status::text
  );
end;
$$;

revoke all on function public.admin_publisher_pay(uuid, integer, text, text, text) from public;
grant execute on function public.admin_publisher_pay(uuid, integer, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 9) Yönetici: makbuz listesi + itiraz kapatma
-- ---------------------------------------------------------------------------
create or replace function public.admin_publisher_payouts(
  p_status text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_rows jsonb;
  v_total integer;
begin
  perform public.admin_require('publishers.view');

  select count(*) into v_total
    from public.publisher_payouts pp
   where v_status is null or pp.status::text = v_status;

  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.sent_at desc), '[]'::jsonb)
    into v_rows
    from (
      select pp.id, pp.user_id,
             coalesce(p.first_name, p.username) as display_name,
             p.username,
             pp.amount_minor, pp.currency,
             pp.payout_asset, pp.payout_network, pp.payout_address_masked,
             pp.reference, pp.status::text as status, pp.note,
             pp.sent_at, pp.acknowledged_at, pp.disputed_at, pp.dispute_reason,
             pp.resolved_at, pp.resolution_note, pp.withdrawal_id
        from public.publisher_payouts pp
        left join public.profiles p on p.id = pp.user_id
       where v_status is null or pp.status::text = v_status
       order by pp.sent_at desc
       limit v_limit offset v_offset
    ) x;

  return jsonb_build_object('rows', v_rows, 'total', v_total,
                            'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.admin_publisher_payouts(text, integer, integer) from public;
grant execute on function public.admin_publisher_payouts(text, integer, integer) to authenticated;

create or replace function public.admin_resolve_publisher_payout(
  p_payout_id uuid,
  p_action text default 'resolved',
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_action text := lower(btrim(coalesce(p_action, 'resolved')));
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 400), '');
  v_payout public.publisher_payouts;
begin
  perform public.admin_require('publishers.finance');
  if v_action <> 'resolved' then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  if v_note is null then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select * into v_payout from public.publisher_payouts where id = p_payout_id;
  if not found then
    raise exception 'payout_not_found' using errcode = 'P0002';
  end if;
  if v_payout.status <> 'disputed' then
    raise exception 'payout_not_disputed' using errcode = '22023';
  end if;

  update public.publisher_payouts
     set status = 'resolved', resolved_at = now(), resolved_by = v_uid,
         resolution_note = v_note
   where id = v_payout.id returning * into v_payout;

  perform public.publisher_notify(
    v_payout.user_id,
    'payout_resolved',
    'Ödeme itirazın sonuçlandı',
    left(coalesce(v_note, 'İtirazın kapatıldı.'), 240),
    jsonb_build_object('payout_id', v_payout.id, 'deep_link', '/publisher/payouts'),
    'publisher-payout-resolved:' || v_payout.id::text,
    'Your payout dispute was resolved',
    left(coalesce(v_note, 'Your dispute was closed.'), 240)
  );

  perform public.admin_log(
    'publisher_payout_resolved', 'publisher_payouts', v_payout.id::text,
    jsonb_build_object('status', 'disputed'),
    jsonb_build_object('status', v_payout.status::text),
    v_note
  );

  return jsonb_build_object('id', v_payout.id, 'status', v_payout.status::text);
end;
$$;

revoke all on function public.admin_resolve_publisher_payout(uuid, text, text) from public;
grant execute on function public.admin_resolve_publisher_payout(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 10) Yönetici: program ayarları
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_publisher_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.publisher_settings;
begin
  perform public.admin_require('publishers.view');
  select * into v_settings from public.publisher_settings where id = 1;
  return jsonb_build_object(
    'applications_open', coalesce(v_settings.applications_open, true),
    'required_photos', coalesce(v_settings.required_photos, 5),
    'condition_version', v_settings.default_condition_version,
    'condition_count', (
      select count(*)::int from public.publisher_conditions c
       where c.version = v_settings.default_condition_version
    ),
    'updated_at', v_settings.updated_at
  );
end;
$$;

revoke all on function public.admin_get_publisher_settings() from public;
grant execute on function public.admin_get_publisher_settings() to authenticated;

create or replace function public.admin_set_publisher_settings(
  p_applications_open boolean default null,
  p_required_photos smallint default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('publishers.manage');
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if p_required_photos is not null and p_required_photos not between 1 and 8 then
    raise exception 'invalid_photo_count' using errcode = '22023';
  end if;
  if p_applications_open is null and p_required_photos is null then
    raise exception 'nothing_to_update' using errcode = '22023';
  end if;

  select to_jsonb(ps) into v_before from public.publisher_settings ps where ps.id = 1;

  update public.publisher_settings
     set applications_open = coalesce(p_applications_open, applications_open),
         required_photos = coalesce(p_required_photos, required_photos),
         updated_at = now()
   where id = 1
   returning to_jsonb(publisher_settings) into v_after;

  perform public.admin_log(
    'publisher_settings_updated', 'publisher_settings', '1', v_before, v_after, v_reason
  );

  return v_after || jsonb_build_object('actor_id', v_uid);
end;
$$;

revoke all on function public.admin_set_publisher_settings(boolean, smallint, text) from public;
grant execute on function public.admin_set_publisher_settings(boolean, smallint, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230410000', 'publisher_admin_panel_and_payouts')
on conflict (version) do update set name = excluded.name;
