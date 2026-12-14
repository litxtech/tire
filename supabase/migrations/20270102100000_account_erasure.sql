-- Hesap silme: iki fazlı kesin silme
--
-- Faz A (anında; kullanıcı veya yönetici tetikler): kimlik, profil, içerik,
-- sosyal ilişkiler, bildirimler, cihaz/push kayıtları, KYC ve oturumlar
-- silinir; auth satırı anonim bir kabuğa döner ve 100 yıl yasaklanır; avatar,
-- gönderi ve KYC nesneleri için R2/Storage temizleme kuyruğu doldurulur.
-- Faz B (30 gün sonra; Worker cron'u çağırır): bakiyeler ve yalnızca bu kişiye
-- ait mali kayıtlar silinir, sohbet medyası kuyruğa alınır.
--
-- Bilinçli olarak KORUNAN şeyler (canlı şema doğrulandı):
--   * auth.users satırı silinmez: 16+ tablo "on delete restrict" ile bağlı.
--     E-posta boşaltıldığı için aynı adresle yeni hesap açılabilir, eski id
--     geri dönülemez; kabuk anonim kalır.
--   * mesaj gövdeleri ve profiles satırı: ürün kararı gereği karşı tarafta
--     "Silinmiş kullanıcı" olarak görünür kalır. Profil tombstone'a döner.
--   * çağrıda arayan tarafa ait call_charges: karşı kullanıcının kazanç
--     kanıtıdır, silinmez; bağlı auth kabuğu anonim olduğu için kimseye
--     geri eşlenemez.
--   * son 90 gün içindeki ödemeler: iade (refund) eşleştirmesi için sürülür.
--   * unresolved withdrawal varsa kazanç defteri: ödeme kanıtı korunur,
--     yalnızca IBAN/hesap sahibi PII'si anonimleştirilir.
--   * finance_audit_log / admin_audit_log: anonim uuid ile saklanır.

begin;

-- ---------------------------------------------------------------------------
-- 0) Değiştirilemezlik bekçisine silme anahtarı
-- ---------------------------------------------------------------------------

-- prevent_financial_mutation canlıda 9 tabloda: call_charges, coin_ledger,
-- commission_ledger, earnings_ledger, earnings_releases, finance_audit_log,
-- payment_events, payment_refunds, withdrawal_events. (admin_audit_log ayrı
-- bir fonksiyon kullanır ve ona dokunulmaz.)
create or replace function public.prevent_financial_mutation()
returns trigger
language plpgsql
as $$
begin
  if coalesce(current_setting('app.erasure', true), '') = 'on'
     and current_user in ('postgres', 'supabase_admin') then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  raise exception 'immutable_financial_record';
end;
$$;

-- ---------------------------------------------------------------------------
-- 1) Zamanlama ve medya kuyruğu
-- ---------------------------------------------------------------------------

create table if not exists public.account_deletions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  actor text not null default 'self' check (actor in ('self', 'admin')),
  phase text not null default 'personal_erased'
    check (phase in ('personal_erased', 'erased', 'cancelled')),
  reason text check (reason is null or char_length(reason) <= 200),
  requested_at timestamptz not null default now(),
  purge_at timestamptz not null default now() + interval '30 days',
  personal_erased_at timestamptz not null default now(),
  financial_erased_at timestamptz,
  personal_summary jsonb not null default '{}'::jsonb,
  financial_summary jsonb not null default '{}'::jsonb
);

create index if not exists account_deletions_due_idx
  on public.account_deletions (purge_at)
  where phase = 'personal_erased';

alter table public.account_deletions enable row level security;
revoke all on public.account_deletions from public, anon, authenticated;

-- Önek tutuluyor, tek tek anahtar değil: R2'de eski avatar sürümleri ve
-- yarıda kalan yüklemeler hiçbir tablo satırına bağlı değil; önek listeleme
-- onları da yakalar. (feed medyası da avatars/<uid>/ öneki altına yükleniyor.)
create table if not exists public.media_purge_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  scope text not null check (scope in ('r2-avatars', 'r2-chat', 'storage-kyc')),
  prefix text not null unique check (char_length(prefix) between 1 and 200),
  phase text not null default 'personal' check (phase in ('personal', 'financial')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'done', 'failed', 'skipped')),
  attempts smallint not null default 0 check (attempts >= 0),
  objects_deleted integer not null default 0 check (objects_deleted >= 0),
  last_error text,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists media_purge_due_idx
  on public.media_purge_queue (next_attempt_at)
  where status in ('queued', 'failed', 'running');

create index if not exists media_purge_user_idx
  on public.media_purge_queue (user_id);

alter table public.media_purge_queue enable row level security;
revoke all on public.media_purge_queue from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Medya kuyruğuna önek ekleme
-- ---------------------------------------------------------------------------

create or replace function public.queue_media_purge(p_uid uuid, p_phase text)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows integer := 0;
begin
  if p_uid is null then
    return 0;
  end if;

  insert into public.media_purge_queue (user_id, scope, prefix, phase)
  values
    -- Kişisel faz: avatar ve gönderi nesneleri aynı önekte, KYC Storage'ta.
    (p_uid, 'r2-avatars', 'avatars/' || p_uid::text || '/', 'personal'),
    (p_uid, 'storage-kyc', p_uid::text || '/', 'personal'),
    -- Mali faz: sohbet medyası 30 gün bekler; karşı tarafın görüntüleme
    -- hakkı var ve yönetici iptal edebilir.
    (p_uid, 'r2-chat', 'chat/' || p_uid::text || '/', 'financial')
  on conflict (prefix) do update
    set phase = excluded.phase,
        status = 'queued',
        next_attempt_at = least(public.media_purge_queue.next_attempt_at, now());

  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

revoke all on function public.queue_media_purge(uuid, text) from public, anon;
grant execute on function public.queue_media_purge(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3) Faz A - kişisel veri ve içerik
-- ---------------------------------------------------------------------------

create or replace function public.erase_personal_data(p_uid uuid, p_actor text)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'auth', 'storage', 'pg_temp'
as $$
declare
  v_posts integer;
  v_comments integer;
  v_notifications integer;
  v_messages integer;
  v_friends integer;
begin
  if p_uid is null then
    raise exception 'invalid_user';
  end if;

  -- Sayaçlar silmeden önce alınır: özet raporda anlamı olan değerler bunlar.
  select count(*) into v_posts from public.feed_posts where user_id = p_uid;
  select count(*) into v_comments from public.feed_comments where user_id = p_uid;
  select count(*) into v_notifications
    from public.notifications where user_id = p_uid or actor_id = p_uid;
  select count(*) into v_messages from public.messages where sender_id = p_uid;
  select count(*) into v_friends
    from public.friendships
   where (requester_id = p_uid or addressee_id = p_uid)
     and status = 'accepted';

  -- Nesne önekleri satırlar silinmeden kuyruğa alınmalı.
  perform public.queue_media_purge(p_uid, 'personal');

  -- Mesajlaşma: gövdeler kalır (ürün kararı), kişiye özel yan veriler silinir.
  delete from public.message_receipts where user_id = p_uid;
  delete from public.message_reactions where user_id = p_uid;
  delete from public.message_deletions where user_id = p_uid;
  delete from public.message_translations where user_id = p_uid;
  delete from public.translation_usage where user_id = p_uid;

  -- İçerik: profil satırı silinmediği için profiles_feed_cleanup tetiklenmez;
  -- çocuk -> ebeveyn sırasıyla açıkça temizlenir.
  delete from public.feed_post_views where viewer_id = p_uid;
  delete from public.feed_comments where user_id = p_uid;
  delete from public.feed_likes where user_id = p_uid;
  delete from public.friendships where requester_id = p_uid or addressee_id = p_uid;
  delete from public.feed_posts where user_id = p_uid;

  -- Sosyal ve kişisel kayıtlar
  delete from public.blocks where blocker_id = p_uid or blocked_id = p_uid;
  delete from public.reports where reporter_id = p_uid or reported_user_id = p_uid;
  delete from public.profile_views where viewer_id = p_uid or viewed_id = p_uid;
  delete from public.notifications where user_id = p_uid or actor_id = p_uid;
  delete from public.invites where inviter_id = p_uid or invitee_id = p_uid;
  delete from public.invite_codes where user_id = p_uid;
  delete from public.user_presence where user_id = p_uid;
  delete from public.user_devices where user_id = p_uid;
  delete from public.user_activity_days where user_id = p_uid;
  delete from public.task_notifications where user_id = p_uid;
  delete from public.finance_notifications where user_id = p_uid;
  delete from public.user_avatar_frames where user_id = p_uid;
  delete from public.support_ticket_messages where author_id = p_uid;
  delete from public.support_tickets where user_id = p_uid;
  delete from public.kyc_documents where user_id = p_uid;
  delete from public.kyc_verifications where user_id = p_uid;
  delete from public.age_verifications where user_id = p_uid;
  delete from public.admin_members where user_id = p_uid;

  -- Push ve haftalık servet üyeliği
  delete from public.push_queue where user_id = p_uid;
  delete from public.push_devices where user_id = p_uid;
  delete from public.push_preferences where user_id = p_uid;
  delete from public.weekly_wealth_membership where user_id = p_uid;

  -- Arşivdeki satır toplamı koruyarak anonimleştirilir (sıralama bozulmaz).
  update public.weekly_wealth_archives a
     set entries = (
       select jsonb_agg(
                case
                  when e.value ->> 'user_id' = p_uid::text then
                    (e.value - 'user_id' - 'avatar_url')
                    || jsonb_build_object('username', 'Silinmiş kullanıcı')
                  else e.value
                end
                order by e.ordinality)
       from jsonb_array_elements(a.entries) with ordinality as e(value, ordinality)
     )
   where exists (
     select 1
       from jsonb_array_elements(a.entries) as x(value)
      where x.value ->> 'user_id' = p_uid::text
   );

  -- Çığıran tarafın call_charge bağları kesilir ki Faz B o kaydı silebilsin;
  -- çağrı satırının kendisi karşı tarafın geçmişi için kalır.
  update public.calls
     set call_charge_id = null
   where (caller_id = p_uid or callee_id = p_uid)
     and call_charge_id is not null;

  update public.calls
     set status = 'cancelled',
         end_reason = coalesce(end_reason, 'unavailable'),
         ended_at = coalesce(ended_at, now())
   where status in ('ringing', 'accepted')
     and (caller_id = p_uid or callee_id = p_uid);

  -- Profil tombstone: kimlik alanları temizlenir, satır karşı tarafın akışını
  -- çökertmemek için var kalır. username_lower GENERATED kolondur, username
  -- değişince kendisi yeniden üretilir (elle yazmak 428C9 verir).
  -- discoverable kapanır ki arama/keşfet tombstone'u hiç geri getirmesin.
  update public.profiles
     set username = 'deleted_' || left(replace(p_uid::text, '-', ''), 10),
         first_name = null,
         last_name = null,
         bio = null,
         gender = null,
         avatar_url = null,
         avatar_key = null,
         country_code = null,
         equipped_frame_id = null,
         discoverable = false,
         updated_at = now()
   where id = p_uid;

  -- Doğum tarihi, rol, konum: tamamen silinir.
  delete from public.profiles_private where user_id = p_uid;

  -- Oturumlar, yenileme tokenları (user_id burada text), ikinci faktorler.
  delete from auth.sessions where user_id = p_uid;
  delete from auth.refresh_tokens where user_id = p_uid::text;
  delete from auth.mfa_factors where user_id = p_uid;
  delete from auth.one_time_tokens where user_id = p_uid;

  update auth.identities
     set provider_id = p_uid::text,
         identity_data = jsonb_build_object('sub', p_uid::text),
         updated_at = now()
   where user_id = p_uid;

  -- E-posta boşaltılır: aynı adres yeniden kullanılabilir, kabuk anonim kalır.
  -- auth.users'ta email_confirm yok; doğrulama alanları *_confirmed_at
  -- şeklinde ve confirmed_at bunlardan türetilen GENERATED kolondur.
  -- deleted_at GoTrue'nun kendi işareti: admin kullanıcı listesi bu satırı
  -- düşürür, yani kabuk panelde de görünmez olur.
  update auth.users
     set email = 'deleted+' || replace(p_uid::text, '-', '') || '@deleted.invalid',
         phone = null,
         encrypted_password = '',
         email_confirmed_at = null,
         phone_confirmed_at = null,
         invited_at = null,
         confirmation_token = '',
         confirmation_sent_at = null,
         recovery_token = '',
         recovery_sent_at = null,
         email_change = '',
         email_change_token_new = '',
         email_change_token_current = '',
         email_change_sent_at = null,
         email_change_confirm_status = 0,
         phone_change = '',
         phone_change_token = '',
         phone_change_sent_at = null,
         reauthentication_token = '',
         reauthentication_sent_at = null,
         last_sign_in_at = null,
         raw_user_meta_data = '{}'::jsonb,
         raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
                             - 'role' - 'provider_role',
         is_sso_user = false,
         deleted_at = now(),
         banned_until = now() + interval '100 years',
         updated_at = now()
   where id = p_uid;

  return jsonb_build_object(
    'feed_posts_deleted', v_posts,
    'feed_comments_deleted', v_comments,
    'notifications_deleted', v_notifications,
    'friends_removed', v_friends,
    'messages_kept', v_messages,
    'actor', p_actor
  );
end;
$$;

revoke all on function public.erase_personal_data(uuid, text) from public, anon, authenticated;
grant execute on function public.erase_personal_data(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4) Faz B - bakiye ve mali kayıtlar
-- ---------------------------------------------------------------------------

create or replace function public.erase_financial_records(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'auth', 'storage', 'pg_temp'
as $$
declare
  v_open_withdrawals boolean;
  v_ledger integer := 0;
  v_ledger_left integer := 0;
  v_charges integer := 0;
  v_payments integer := 0;
  v_rewards integer := 0;
  v_wallet_coins integer := 0;
begin
  if p_uid is null then
    raise exception 'invalid_user';
  end if;

  -- Uçan ödeme/ödeme talebi varsa kazanç defteri kanıt olarak kalır.
  select exists (
    select 1 from public.withdrawal_requests wr
     where wr.user_id = p_uid and wr.resolved_at is null
  ) into v_open_withdrawals;

  select count(*) into v_ledger from public.coin_ledger where user_id = p_uid;

  -- Sohbet medyası 30 günlük itiraz süresi sonrası kuyruğa girer.
  perform public.queue_media_purge(p_uid, 'financial');

  perform set_config('app.erasure', 'on', true);

  -- task_rewards <-> coin_ledger arasında karşılıklı RESTRICT FK döngüsü var.
  -- Döngü task_rewards tarafından kırılır; coin_ledger.task_reward_id
  -- boşaltılmaz, çünkü coin_ledger_relation beklemesi entry_type
  -- 'task_reward' satırının en az bir bağ taşımasını zorunlu kılıyor ve
  -- boşaltma 23514 ile tüm mali silmeyi iptal ediyordu (canlı testte görüldü).
  -- Bekleyen ödeme talebi olan hesapta görev ödülleri ve defter satırları
  -- kazancın dayanağı olarak kalır; kimlik zaten silinmiş profil maskeyle
  -- örtüldüğü için kişisel veri taşımazlar.
  if not v_open_withdrawals then
    select count(*) into v_rewards
      from public.task_rewards where user_id = p_uid;

    update public.task_rewards tr
       set ledger_id = null
     where tr.user_id = p_uid and tr.ledger_id is not null;

    delete from public.coin_ledger cl
     where cl.task_reward_id in (
       select tr.id from public.task_rewards tr where tr.user_id = p_uid
     );

    delete from public.task_rewards where user_id = p_uid;
  end if;

  if v_open_withdrawals then
    -- IBAN ve hesap bilgisi silinir, talep ve kazanç satırları kalır.
    -- account_holder/bank_name NOT NULL, payout_methods_channel ise
    -- iban <-> account_number tekini zorunlu tutuyor; bu yüzden maskeleme
    -- boşaltarak değil yer tutucuyla yapılır (canlı testte 23502/23514
    -- verildiği için bu şekli aldı).
    update public.payout_methods
       set account_holder = 'REDACTED',
           bank_name = 'REDACTED',
           iban = case when iban is not null then 'REDACTED' else null end,
           account_number = case when account_number is not null then 'REDACTED' else null end,
           bank_address = null,
           updated_at = now()
     where user_id = p_uid;

    -- Talep satırı kanıt olarak kalsa da içindeki IBAN kopyası aynı kişisel
    -- veridir; anahtar adı korunarak maskelenir.
    update public.withdrawal_requests
       set payout_snapshot = coalesce((
             select jsonb_object_agg(k, case
                      when k in ('iban', 'account_number', 'account_holder',
                                 'bank_name', 'bank_address', 'holder')
                        then '"REDACTED"'::jsonb else v end)
             from jsonb_each(payout_snapshot) as t(k, v)
           ), '{}'::jsonb),
           updated_at = now()
     where user_id = p_uid;
  else
    delete from public.earnings_releases where user_id = p_uid;
    delete from public.commission_ledger where callee_id = p_uid;
    -- Kendi kazanç satırları önce gider: call_charges üzerindeki
    -- earnings_ledger_call_charge_id_fkey (RESTRICT) aksi halde ücret
    -- silmeyi iptal ettiriyor (canlı testte 23503 görüldü).
    delete from public.earnings_ledger where user_id = p_uid;

    -- Silinecek ücretin dayandığı coin_ledger satırı KALIR: o satır çağıran
    -- kullanıcının kendi harcama kanıtıdır ve RESTRICT FK ile ücreti tutar.
    -- Böyle bir satır varsa ücret silinmez (ürün kararı: karşı tarafın
    -- kaydına dokunma), fonksiyon 23503 ile iptal olmaz.
    select count(*) into v_charges
      from public.call_charges cc
     where cc.callee_id = p_uid
       and not exists (
         select 1 from public.earnings_ledger el
          where el.call_charge_id = cc.id
            and el.user_id <> p_uid
       )
       and not exists (
         select 1 from public.coin_ledger cl
          where cl.call_charge_id = cc.id
            and cl.user_id <> p_uid
       );

    delete from public.call_charges cc
     where cc.callee_id = p_uid
       and not exists (
         select 1 from public.earnings_ledger el
          where el.call_charge_id = cc.id
            and el.user_id <> p_uid
       )
       and not exists (
         select 1 from public.coin_ledger cl
          where cl.call_charge_id = cc.id
            and cl.user_id <> p_uid
       );

    -- cc.caller_id = p_uid olan çağrı ücretleri KALIR: o kayıt karşı
    -- kullanıcının kazancının dayanağıdır (ürün kararı).
    delete from public.earnings_ledger where user_id = p_uid;

    delete from public.withdrawal_events where user_id = p_uid;
    delete from public.withdrawal_requests where user_id = p_uid;
    delete from public.payout_methods where user_id = p_uid;
    delete from public.earnings_wallets where user_id = p_uid;
  end if;

  -- Satın alma tarafı: son 90 günün ödemeleri iade eşleştirmesi için durur.
  delete from public.payment_events pe
   where pe.payment_id in (
     select pp.id from public.payments pp
      where pp.user_id = p_uid
        and (pp.paid_at is null or pp.paid_at < now() - interval '90 days')
   );

  delete from public.payment_refunds pr
   where pr.payment_id in (
     select pp.id from public.payments pp
      where pp.user_id = p_uid
        and (pp.paid_at is null or pp.paid_at < now() - interval '90 days')
   );

  select count(*) into v_payments from public.payments pp
   where pp.user_id = p_uid
     and (pp.paid_at is null or pp.paid_at < now() - interval '90 days');

  delete from public.coin_ledger cl
   where cl.user_id = p_uid
     and (cl.payment_id is null
          or not exists (
            select 1 from public.payments pp
             where pp.id = cl.payment_id
               and pp.paid_at >= now() - interval '90 days'
          ))
     -- Bekleyen ödeme talebi olan hesapta task_rewards satırları kanıt olarak
     -- duruyor; onların defter satırı silinirse RESTRICT FK fonksiyonu
     -- iptal ettirir (canlı testte 23503 görüldü).
     and not exists (
       select 1 from public.task_rewards tr where tr.ledger_id = cl.id
     );

  delete from public.payments pp
   where pp.user_id = p_uid
     and (pp.paid_at is null or pp.paid_at < now() - interval '90 days');

  select coalesce(sum(total_coins), 0) into v_wallet_coins
    from public.coin_wallets where user_id = p_uid;

  delete from public.coin_wallets where user_id = p_uid;

  if not v_open_withdrawals then
    -- Bağlı defter satırları silindiyse kalan coin_ledger satırları da gider.
    delete from public.coin_ledger where user_id = p_uid;
  end if;

  select count(*) into v_ledger_left from public.coin_ledger where user_id = p_uid;

  perform set_config('app.erasure', 'off', true);

  return jsonb_build_object(
    'coin_ledger_deleted', greatest(0, v_ledger - v_ledger_left),
    'coin_ledger_retained', v_ledger_left,
    'task_rewards_deleted', v_rewards,
    'call_charges_deleted', v_charges,
    'payments_deleted', v_payments,
    'coins_forfeited', v_wallet_coins,
    'earnings_retained_for_withdrawal', v_open_withdrawals
  );
end;
$$;

revoke all on function public.erase_financial_records(uuid) from public, anon, authenticated;
grant execute on function public.erase_financial_records(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 5) Kullanıcı girişi
-- ---------------------------------------------------------------------------

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = 'public', 'auth', 'storage', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_summary jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select pp.role::text into v_role
    from public.profiles_private pp
   where pp.user_id = v_uid;

  if v_role = 'admin' then
    raise exception 'account_protected' using errcode = '42501';
  end if;

  -- Çözümü bekleyen ödeme talebi varsa para kaybı olmaması için durdur.
  if exists (
    select 1 from public.withdrawal_requests wr
     where wr.user_id = v_uid and wr.resolved_at is null
  ) then
    raise exception 'withdrawal_pending' using errcode = 'P0001';
  end if;

  -- Satır önce yazılır: yarıda kalan bir işlem bile takvimi kaydetmesin.
  insert into public.account_deletions (user_id, actor, phase)
  values (v_uid, 'self', 'personal_erased')
  on conflict (user_id) do nothing;

  v_summary := public.erase_personal_data(v_uid, 'self');

  update public.account_deletions
     set phase = 'personal_erased',
         personal_summary = coalesce(v_summary, '{}'::jsonb),
         personal_erased_at = now()
   where user_id = v_uid;
end;
$function$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;

-- Silme ekranının "kalıcı silinme tarihi" gösterebilmesi için.
create or replace function public.my_deletion_status()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'phase', ad.phase,
    'requested_at', ad.requested_at,
    'purge_at', ad.purge_at,
    'financial_erased_at', ad.financial_erased_at
  )
  from public.account_deletions ad
  where ad.user_id = (select auth.uid());
$$;

revoke all on function public.my_deletion_status() from public, anon;
grant execute on function public.my_deletion_status() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6) Yönetici yolları
-- ---------------------------------------------------------------------------

-- Yönetici panelinden silme: bekleme süresi olmadan A + B.
create or replace function public.admin_erase_account(p_user_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'auth', 'storage', 'pg_temp'
as $$
declare
  v_personal jsonb;
  v_financial jsonb;
begin
  if p_user_id is null then
    raise exception 'invalid_user';
  end if;

  -- service_role anahtarı (auth.uid null) veya users.manage yetkisiyle gelir.
  if (select auth.uid()) is not null then
    perform public.admin_require('users.manage');
  end if;

  if exists (
    select 1 from public.profiles_private pp
     where pp.user_id = p_user_id and pp.role::text in ('admin', 'superadmin')
  ) then
    raise exception 'account_protected' using errcode = '42501';
  end if;

  insert into public.account_deletions (user_id, actor, phase, reason)
  values (p_user_id, 'admin', 'personal_erased', left(coalesce(p_reason, ''), 200))
  on conflict (user_id) do update
    set actor = 'admin',
        reason = coalesce(excluded.reason, public.account_deletions.reason);

  v_personal := public.erase_personal_data(p_user_id, 'admin');
  v_financial := public.erase_financial_records(p_user_id);

  update public.account_deletions
     set phase = 'erased',
         personal_summary = coalesce(v_personal, '{}'::jsonb),
         financial_summary = coalesce(v_financial, '{}'::jsonb),
         financial_erased_at = now()
   where user_id = p_user_id;

  return jsonb_build_object('personal', v_personal, 'financial', v_financial);
end;
$$;

revoke all on function public.admin_erase_account(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_erase_account(uuid, text) to service_role;

-- Purge takvimini iptal eder. Silinmiş kişisel veri geri gelmez; yalnızca
-- Faz B ve sohbet medyası beklemeye alınır.
create or replace function public.admin_cancel_account_deletion(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows integer := 0;
begin
  if (select auth.uid()) is not null then
    perform public.admin_require('users.manage');
  end if;

  update public.account_deletions
     set phase = 'cancelled'
   where user_id = p_user_id
     and phase = 'personal_erased';

  get diagnostics v_rows = row_count;

  update public.media_purge_queue
     set status = 'skipped'
   where user_id = p_user_id
     and scope = 'r2-chat'
     and status = 'queued';

  return v_rows > 0;
end;
$$;

revoke all on function public.admin_cancel_account_deletion(uuid) from public, anon, authenticated;
grant execute on function public.admin_cancel_account_deletion(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 7) Worker cron girişleri
-- ---------------------------------------------------------------------------

create or replace function public.finalize_due_account_deletions()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
  v_results jsonb := '[]'::jsonb;
  v_financial jsonb;
begin
  for v_row in
    select ad.user_id, ad.purge_at
      from public.account_deletions ad
     where ad.purge_at <= now()
       and (
         -- İlk geçiş: 30 günlük itiraz süresi dolan hesaplar.
         ad.phase = 'personal_erased'
         -- İkinci geçiş: bekleyen ödeme talebi yüzünden mali kayıtları
         -- tutulan hesaplar. Talep sonuçlanınca sonraki cron kalan
         -- kayıtları siler; özet artığı bayrak kalkar ve satır kendiliğinden
         -- kuyruktan düşer.
         or (ad.phase = 'erased'
             and ad.financial_summary ->> 'earnings_retained_for_withdrawal' = 'true'
             and not exists (
               select 1 from public.withdrawal_requests wr
                where wr.user_id = ad.user_id and wr.resolved_at is null
             ))
       )
     order by ad.purge_at
     limit 20
  loop
    begin
      v_financial := public.erase_financial_records(v_row.user_id);

      update public.account_deletions
         set phase = 'erased',
             financial_summary = coalesce(v_financial, '{}'::jsonb),
             financial_erased_at = now()
       where user_id = v_row.user_id;

      v_results := v_results || jsonb_build_object(
        'user_id', v_row.user_id,
        'financial', v_financial
      );
    exception when others then
      -- Tek hesabın hatası diğerlerini ve cron'u durdurmasın.
      update public.account_deletions
         set financial_summary = jsonb_build_object(
               'error', left(sqlerrm, 200),
               'code', sqlstate
             )
       where user_id = v_row.user_id;
    end;
  end loop;

  return jsonb_build_object(
    'processed', jsonb_array_length(v_results),
    'results', v_results,
    'pending', (select count(*) from public.account_deletions
                 where phase = 'personal_erased')
  );
end;
$$;

revoke all on function public.finalize_due_account_deletions() from public, anon, authenticated;
grant execute on function public.finalize_due_account_deletions() to service_role;

-- Kuyruktan iş alır. 'running' satırlar da next_attempt_at geçince geri
-- alınabilir; Worker çökerse nesneler kuyrukta sıkışmaz.
create or replace function public.claim_media_purge_batch(p_limit integer default 20)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows jsonb;
begin
  with picked as (
    update public.media_purge_queue mq
       set status = 'running',
           attempts = mq.attempts + 1,
           next_attempt_at = now() + interval '10 minutes'
     where mq.id in (
       select candidate.id
         from public.media_purge_queue candidate
        where candidate.status in ('queued', 'failed', 'running')
          and candidate.next_attempt_at <= now()
          and candidate.attempts < 8
        order by candidate.next_attempt_at
        limit greatest(1, least(coalesce(p_limit, 20), 50))
       for update skip locked
     )
     returning mq.id, mq.scope, mq.prefix
  )
  select coalesce(
           jsonb_agg(jsonb_build_object('id', id, 'scope', scope, 'prefix', prefix) order by id),
           '[]'::jsonb
         )
    into v_rows
    from picked;

  return v_rows;
end;
$$;

revoke all on function public.claim_media_purge_batch(integer) from public, anon, authenticated;
grant execute on function public.claim_media_purge_batch(integer) to service_role;

create or replace function public.report_media_purge_result(
  p_id bigint,
  p_ok boolean,
  p_deleted integer default 0,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.media_purge_queue
     set status = case
                    when p_ok then 'done'
                    when attempts >= 8 then 'failed'
                    else 'queued'
                  end,
         objects_deleted = objects_deleted + greatest(coalesce(p_deleted, 0), 0),
         last_error = case when p_ok then null
                          else left(coalesce(p_error, 'unknown'), 200) end,
         next_attempt_at = case
                             when p_ok then next_attempt_at
                             else now() + make_interval(
                                    mins => least(240, 5 * power(2, attempts)::int)
                                  )
                           end,
         completed_at = case when p_ok then now() else completed_at end
   where id = p_id;
end;
$$;

revoke all on function public.report_media_purge_result(bigint, boolean, integer, text)
  from public, anon, authenticated;
grant execute on function public.report_media_purge_result(bigint, boolean, integer, text)
  to service_role;

-- Kuyruk sağlığı için tek bakış (Worker logs / teşhis).
create or replace function public.media_purge_stats()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'queued', (select count(*) from public.media_purge_queue where status = 'queued'),
    'running', (select count(*) from public.media_purge_queue where status = 'running'),
    'failed', (select count(*) from public.media_purge_queue where status = 'failed'),
    'done', (select count(*) from public.media_purge_queue where status = 'done'),
    'objects_deleted', (select coalesce(sum(objects_deleted), 0) from public.media_purge_queue),
    'due_now', (select count(*) from public.media_purge_queue
                 where status in ('queued', 'failed') and next_attempt_at <= now())
  );
$$;

revoke all on function public.media_purge_stats() from public, anon, authenticated;
grant execute on function public.media_purge_stats() to service_role;

commit;
