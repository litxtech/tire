-- =============================================================================
-- 20270228360000_admin_reset_test_accounts.sql
--
-- Admin/test hesaplarını (support, review, yellow) uçtan uca sıfırlar:
-- coin bakiyesi, satın alma/iade kayıtları, çağrı-görev-hediye kazançları,
-- sohbet ve arama geçmişi, bildirimler, cihaz/analitik veriler, ajans
-- kayıtları ve denetim logları.
--
-- KALANLAR (hesap yaşamaya devam etsin diye):
--   * auth.users (e-posta/şifre), profiles, profiles_private
--   * admin_members + admin_member_permissions (panel erişimi)
--   * KYC / age_verification / yasa onayı kayıtları (uyum kanıtı)
--
-- GÜVENLİ MOD (varsayılan, p_purge_shared = false):
--   Yalnızca admin hesaplarına ait satırlar silinir. Gerçek bir kullanıcının
--   coin defterine veya kazanç hakkına dayanan satırlar (gerçek kullanıcıya
--   gönderilmiş hediye, gerçek kullanıcıdan alınan ücretli çağrı, gerçek
--   kullanıcının satın aldığı özel fotoğraf) KORUNUR; o satır silinemiyorsa
--   sonuçta "error/protected" olarak raporda görünür. Böylece gerçek
--   kullanıcıların bakiye geçmişi ve kazanç hak edişleri bozulmaz.
--   p_purge_shared = true bu korumayı kaldırır (geri alınamaz).
--
-- Silinen finans/içerik satırları public.admin_reset_archive tablosuna JSONB
-- olarak yedeklenir (analitik gürültü hariç). Geri yükleme elle yapılır.
--
-- Kullanım:
--   -- 1) only sayım, hiçbir şey silinmez:
--   select * from public.admin_reset_test_accounts(
--     p_emails => array['sonertoprak97@gmail.com','x@litxtech.com','bavul9761@gmail.com']);
--   -- 2) gerçek silme:
--   select * from public.admin_reset_test_accounts(
--     p_emails => array[...], p_confirm => 'RESET', p_dry_run => false);
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Arşiv
-- ---------------------------------------------------------------------------

create table if not exists public.admin_reset_archive (
  id bigint generated always as identity primary key,
  run_id uuid not null,
  uid uuid,
  tbl text not null,
  row jsonb not null,
  created_at timestamptz not null default now()
);

comment on table public.admin_reset_archive is
  'admin_reset_test_accounts() silmeden once yedekledigi satirlar (JSONB).';

alter table public.admin_reset_archive enable row level security;
revoke all on table public.admin_reset_archive from public, anon, authenticated;
grant select, insert on table public.admin_reset_archive to service_role;

-- ---------------------------------------------------------------------------
-- 2) Denetim bekçisine kontrollü silme anahtarı
--    prevent_admin_audit_mutation() eskiden her değişiklikte
--    'immutable_audit_record' veriyordu. Artık prevent_financial_mutation ile
--    AYNI sözleşmeyi kullanır: app.erasure = 'on' ve postgres/supabase_admin
--    rolüyle yapılan DELETE'lere izin verilir. UPDATE/INSERT hâlâ yasaktır,
--    yani normal çalışma sırasında denetim kayıtları dokunulmaz kalır.
-- ---------------------------------------------------------------------------

create or replace function public.prevent_admin_audit_mutation()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE'
     and coalesce(current_setting('app.erasure', true), '') = 'on'
     and current_user in ('postgres', 'supabase_admin') then
    return old;
  end if;

  raise exception 'immutable_audit_record';
end;
$$;

revoke all on function public.prevent_admin_audit_mutation() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Yardımcı: arşivle + sil. Tek bir tablo/kural işler; hata olursa
--    fonksiyonu iptal etmez, jsonb içinde raporlar (o satır geri alınır).
--    p_where içinde hedef küme her zaman $2 (uuid[]) olarak yazılır.
-- ---------------------------------------------------------------------------

create or replace function public.admin_reset_delete(
  p_run uuid,
  p_table text,
  p_where text,
  p_uids uuid[],
  p_archive boolean default true,
  p_uid_col text default null,
  p_dry_run boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows integer := 0;
begin
  if to_regclass('public.' || p_table) is null then
    return jsonb_build_object('skipped', 'missing_table');
  end if;

  begin
    if p_dry_run then
      execute format('select count(*) from public.%I t where %s', p_table, p_where)
        into v_rows using p_run, p_uids;
      return jsonb_build_object('would_delete', v_rows);
    end if;

    if p_archive then
      if p_uid_col is not null then
        execute format(
          'insert into public.admin_reset_archive (run_id, uid, tbl, row)
           select $1, t.%I, %L, to_jsonb(t) from public.%I t where %s',
          p_uid_col, p_table, p_table, p_where
        ) using p_run, p_uids;
      else
        execute format(
          'insert into public.admin_reset_archive (run_id, tbl, row)
           select $1, %L, to_jsonb(t) from public.%I t where %s',
          p_table, p_table, p_where
        ) using p_run, p_uids;
      end if;
    end if;

    execute format('delete from public.%I t where %s', p_table, p_where)
      using p_run, p_uids;
    get diagnostics v_rows = row_count;
    return jsonb_build_object('deleted', v_rows);
  exception when others then
    return jsonb_build_object('error', sqlerrm, 'sqlstate', sqlstate);
  end;
end;
$$;

revoke all on function public.admin_reset_delete(uuid, text, text, uuid[], boolean, text, boolean)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) coin_ledger'a bakan RESTRICT/SET NULL bağlarını koparan yardımcı
-- ---------------------------------------------------------------------------

create or replace function public.admin_reset_detach_ledger(
  p_where text,
  p_uids uuid[]
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_note jsonb := '{}'::jsonb;
  v_set text[][];
  v_row text[];
  i integer;
  n integer;
begin
  v_set := array[
    ['task_rewards', 'ledger_id'],
    ['referral_rewards', 'ledger_id'],
    ['star_reward_transactions', 'ledger_id'],
    ['task_reward_ledger', 'coin_ledger_id'],
    ['coin_lot_allocations', 'spend_ledger_id']
  ];
  for i in 1 .. array_length(v_set, 1) loop
    begin
      execute format(
        'update public.%I t set %I = null where t.%I in (select cl.id from public.coin_ledger cl where %s)',
        v_set[i][1], v_set[i][2], v_set[i][2], p_where
      ) using p_uids;
      get diagnostics n = row_count;
      if n > 0 then
        v_note := v_note || jsonb_build_object(v_set[i][1] || '.' || v_set[i][2], n);
      end if;
    exception when others then
      null; -- tablo/sütun yoksa sorun değil, defter silimi zaten denenecek
    end;
  end loop;
  return v_note;
end;
$$;

revoke all on function public.admin_reset_detach_ledger(text, uuid[])
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) Ana fonksiyon
-- ---------------------------------------------------------------------------

create or replace function public.admin_reset_test_accounts(
  p_emails text[] default null,
  p_uids uuid[] default null,
  p_purge_shared boolean default false,
  p_confirm text default null,
  p_dry_run boolean default true
) returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_run uuid := gen_random_uuid();
  v_ids uuid[];
  v_not_admin uuid[];
  v_stat jsonb;
  v_stats jsonb := '{}'::jsonb;
  v_notes jsonb := '{}'::jsonb;
  v_rules text[][];
  v_rule text[];
  v_ag record;
  v_q record;
  v_pair text;
  v_foreign boolean;
  v_new_owner uuid;
  v_mails text[];
  n integer;
  v_pass integer;
  v_dry boolean := coalesce(p_dry_run, true);
begin
  -- Hedef kümesi: uid listesi, e-posta listesi veya (boşsa) tüm admin_members.
  if p_uids is not null and coalesce(array_length(p_uids, 1), 0) > 0 then
    v_ids := p_uids;
  elsif p_emails is not null and coalesce(array_length(p_emails, 1), 0) > 0 then
    select coalesce(array_agg(u.id), '{}') into v_ids
      from auth.users u
     where lower(u.email) = any(select lower(e) from unnest(p_emails) e);
  else
    select coalesce(array_agg(m.user_id), '{}') into v_ids from public.admin_members m;
  end if;

  if coalesce(array_length(v_ids, 1), 0) = 0 then
    raise exception 'no_target_accounts';
  end if;

  -- Güvenlik: hedeflerden biri admin değilse hiçbir şeye dokunma.
  select coalesce(array_agg(x), '{}') into v_not_admin
    from unnest(v_ids) x
   where not exists (select 1 from public.admin_members m where m.user_id = x);
  if coalesce(array_length(v_not_admin, 1), 0) > 0 then
    raise exception 'target_is_not_admin: %',
      (select string_agg(x::text, ',') from unnest(v_not_admin) x);
  end if;

  if not v_dry and coalesce(p_confirm, '') <> 'RESET' then
    raise exception 'confirmation_required: pass p_confirm as RESET';
  end if;

  select coalesce(array_agg(lower(u.email)), '{}') into v_mails
    from auth.users u where u.id = any(v_ids);

  v_pair := case when p_purge_shared then 'or' else 'and' end;

  -- Değiştirilemezlik bekçisine silme anahtarı (current_user = postgres).
  perform set_config('app.erasure', 'on', true);

  v_stats := jsonb_build_object(
    'run_id', v_run,
    'mode', case when p_purge_shared then 'purge_shared' else 'safe' end,
    'dry_run', v_dry,
    'targets', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'uid', m.user_id, 'role', m.role,
               'email', u.email, 'username', p.username,
               'coins', coalesce(w.total_coins, 0))), '[]'::jsonb)
        from public.admin_members m
        left join auth.users u on u.id = m.user_id
        left join public.profiles p on p.id = m.user_id
        left join public.coin_wallets w on w.user_id = m.user_id
       where m.user_id = any(v_ids)
    )
  );

  ---------------------------------------------------------------------------
  -- 4a) Kimliği sökülecek referanslar (ON DELETE SET NULL FK'ler, otomatik)
  --     Kanıt/gerçek kullanıcı satırları silinmez, yönetici bağı boşaltılır.
  ---------------------------------------------------------------------------
  if not v_dry then
    for v_q in
      select distinct c.conrelid::regclass::text as tbl, a.attname as col
        from pg_constraint c
        join lateral unnest(c.conkey) u(attnum) on true
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.attnum
       where c.contype = 'f'
         and c.confrelid in ('auth.users'::regclass, 'public.profiles'::regclass)
         and c.confdeltype = 'n'
         and c.conrelid::regclass::text not in ('admin_members', 'admin_member_permissions')
       order by 1, 2
    loop
      begin
        execute format('update public.%I t set %I = null where t.%I = any($1::uuid[])',
                       v_q.tbl, v_q.col, v_q.col) using v_ids;
        get diagnostics n = row_count;
        if n > 0 then
          v_notes := v_notes || jsonb_build_object('nullify:' || v_q.tbl || '.' || v_q.col, n);
        end if;
      exception when others then
        v_notes := v_notes || jsonb_build_object(
          'nullify_skip:' || v_q.tbl || '.' || v_q.col, left(sqlerrm, 160));
      end;
    end loop;

    -- coin_ledger'i tutan task/star/referral bağları koparılır.
    v_notes := v_notes || jsonb_build_object('ledger_detach_head',
      public.admin_reset_detach_ledger('t.user_id = any($1)', v_ids));
  end if;

  ---------------------------------------------------------------------------
  -- 4b) Analitik, kuyruk, cihaz ve denetim kayıtları (arşivlenmez)
  ---------------------------------------------------------------------------
  v_rules := array[
    ['visitor_events', 't.user_id = any($2)'],
    ['visitor_daily_firsts', 't.user_id = any($2)'],
    ['finance_events', 't.user_id = any($2)'],
    ['notifications', 't.user_id = any($2)'],
    ['task_notifications', 't.user_id = any($2)'],
    ['finance_notifications', 't.user_id = any($2)'],
    ['push_queue', 't.user_id = any($2)'],
    ['user_activity_days', 't.user_id = any($2)'],
    ['user_login_daily', 't.user_id = any($2)'],
    ['user_login_stats', 't.user_id = any($2)'],
    ['user_presence', 't.user_id = any($2)'],
    ['user_devices', 't.user_id = any($2)'],
    ['user_client_info', 't.user_id = any($2)'],
    ['push_devices', 't.user_id = any($2)'],
    ['push_preferences', 't.user_id = any($2)'],
    ['translation_usage', 't.user_id = any($2)'],
    ['official_message_log', 't.target_user_id = any($2)'],
    ['user_email_outbox', 't.user_id = any($2) or lower(t.recipient_email) = any(' || quote_literal(v_mails::text) || '::text[])'],
    ['admin_audit_log', 't.actor_id = any($2)'],
    ['finance_audit_log', 't.actor_id = any($2) or t.target_user_id = any($2)'],
    ['referral_audit_logs', 't.admin_id = any($2)'],
    ['agency_audit_log', 't.actor_id = any($2)'],
    ['star_moderation_events', 't.user_id = any($2) or t.actor_id = any($2)'],
    ['call_history_hidden', 't.user_id = any($2)'],
    ['message_receipts', 't.user_id = any($2)'],
    ['message_reactions', 't.user_id = any($2)'],
    ['message_translations', 't.user_id = any($2)'],
    ['message_deletions', 't.user_id = any($2)'],
    ['message_edit_history', 't.editor_id = any($2)'],
    ['feed_likes', 't.user_id = any($2)'],
    ['feed_post_views', 't.viewer_id = any($2)'],
    ['profile_views', 't.viewer_id = any($2) or t.viewed_id = any($2)']
  ];
  for v_pass in 1 .. coalesce(array_length(v_rules, 1), 0) loop
    v_stats := v_stats || jsonb_build_object(
      v_rules[v_pass][1], public.admin_reset_delete(v_run, v_rules[v_pass][1], v_rules[v_pass][2], v_ids, false, null, v_dry));
  end loop;

  -- Zenginlik arşivindeki kullanıcı satırı anonimleştirilir (sıralama/toplam bozulmaz).
  if not v_dry then
    update public.weekly_wealth_archives a
       set entries = (
         select jsonb_agg(
                  case when e.value ->> 'user_id' = any(select x::text from unnest(v_ids) x)
                       then (e.value - 'user_id' - 'avatar_url')
                            || jsonb_build_object('username', 'Silinmiş kullanıcı')
                       else e.value end
                  order by e.ordinality)
           from jsonb_array_elements(a.entries) with ordinality as e(value, ordinality)
       )
     where exists (
       select 1 from jsonb_array_elements(a.entries) as y(value)
        where y.value ->> 'user_id' = any(select z::text from unnest(v_ids) z)
     );
    get diagnostics n = row_count;
    v_notes := v_notes || jsonb_build_object('weekly_wealth_archives_anonymised', n);
  end if;

  ---------------------------------------------------------------------------
  -- 4c) Sohbet: yöneticinin tek başına yürüttüğü/thread'leri
  ---------------------------------------------------------------------------
  if p_purge_shared then
    v_stats := v_stats || jsonb_build_object('messages',
      public.admin_reset_delete(v_run, 'messages', 't.sender_id = any($2)', v_ids, false, 'sender_id', v_dry));
    v_stat := public.admin_reset_delete(v_run, 'conversations',
      'exists (select 1 from public.conversation_participants cp
         where cp.conversation_id = t.id and cp.user_id = any($2))',
      v_ids, true, null, v_dry);
  else
    v_stat := public.admin_reset_delete(v_run, 'conversations',
      'exists (select 1 from public.conversation_participants cp
         where cp.conversation_id = t.id)
       and not exists (select 1 from public.conversation_participants cp2
         where cp2.conversation_id = t.id and not (cp2.user_id = any($2)))',
      v_ids, true, null, v_dry);
  end if;
  v_stats := v_stats || jsonb_build_object('conversations', v_stat);

  -- Katılımcılık satırı en son düşürülür: aksi halde yukarıdaki "yalnızca
  -- yöneticiler" koşulunu sağlayan sohbet kalmadığı için hiç silinmez.
  v_stats := v_stats || jsonb_build_object('conversation_participants',
    public.admin_reset_delete(v_run, 'conversation_participants',
      't.user_id = any($2)', v_ids, false, 'user_id', v_dry));

  ---------------------------------------------------------------------------
  -- 4d) İçerik ve profil varlıkları (arşivlenir)
  ---------------------------------------------------------------------------
  v_rules := array[
    ['friend_auto_messages', 't.user_id = any($2)'],
    ['feed_comments', 't.user_id = any($2)'],
    ['feed_posts', 't.user_id = any($2)'],
    ['feed_safe_viewers', 't.user_id = any($2)'],
    ['profile_card_media', 't.user_id = any($2)'],
    ['screenshot_attempts', 't.user_id = any($2)'],
    ['support_tickets', 't.user_id = any($2)'],
    ['vip_profile_covers', 't.user_id = any($2)'],
    ['user_avatar_frames', 't.user_id = any($2)'],
    ['weekly_wealth_membership', 't.user_id = any($2)'],
    ['weekly_wealth_coin_overrides', 't.user_id = any($2)'],
    ['star_ratings', 't.user_id = any($2)'],
    ['star_rewards', 't.user_id = any($2)'],
    ['star_reward_transactions', 't.user_id = any($2)'],
    ['star_weekly_results', 't.user_id = any($2)'],
    ['vip_events', 't.user_id = any($2)'],
    ['vip_subscriptions', 't.user_id = any($2)']
  ];
  for v_pass in 1 .. coalesce(array_length(v_rules, 1), 0) loop
    v_stats := v_stats || jsonb_build_object(
      v_rules[v_pass][1], public.admin_reset_delete(v_run, v_rules[v_pass][1], v_rules[v_pass][2], v_ids, true, 'user_id', v_dry));
  end loop;

  -- Destek mesajları: güvenli modda gerçek kullanıcının talebindeki yönetici
  -- cevapları silinmez (author 4a'da anonimleşti), yalnızca yöneticinin kendi
  -- taleplerine ait mesajlar yukarıdaki ticket cascade'i ile düşer.
  if p_purge_shared then
    v_stats := v_stats || jsonb_build_object('support_ticket_messages',
      public.admin_reset_delete(v_run, 'support_ticket_messages',
        't.author_id = any($2)', v_ids, true, 'author_id', v_dry));
  end if;

  ---------------------------------------------------------------------------
  -- 4e) Çift taraflı ilişkiler (güvenli mod: iki taraf da admin)
  ---------------------------------------------------------------------------
  v_stats := v_stats || jsonb_build_object('friendships',
    public.admin_reset_delete(v_run, 'friendships',
      '(t.requester_id = any($2) ' || v_pair || ' t.addressee_id = any($2))',
      v_ids, true, 'requester_id', v_dry));
  v_stats := v_stats || jsonb_build_object('blocks',
    public.admin_reset_delete(v_run, 'blocks',
      '(t.blocker_id = any($2) ' || v_pair || ' t.blocked_id = any($2))',
      v_ids, true, 'blocker_id', v_dry));
  v_stats := v_stats || jsonb_build_object('reports',
    public.admin_reset_delete(v_run, 'reports',
      '(t.reporter_id = any($2) ' || v_pair || ' t.reported_user_id = any($2))',
      v_ids, true, 'reporter_id', v_dry));
  v_stats := v_stats || jsonb_build_object('invites',
    public.admin_reset_delete(v_run, 'invites',
      '(t.inviter_id = any($2) ' || v_pair || ' t.invitee_id = any($2))',
      v_ids, true, 'inviter_id', v_dry));
  v_stats := v_stats || jsonb_build_object('referral_clicks',
    public.admin_reset_delete(v_run, 'referral_clicks',
      't.inviter_user_id = any($2)
       and (t.attributed_user_id is null or t.attributed_user_id = any($2))',
      v_ids, false, 'inviter_user_id', v_dry));

  ---------------------------------------------------------------------------
  -- 4f) Hediye, özel fotoğraf ve çağrılar (gerçek kullanıcı kanıtı korunur)
  ---------------------------------------------------------------------------
  v_stats := v_stats || jsonb_build_object('gift_broadcasts',
    public.admin_reset_delete(v_run, 'gift_broadcasts',
      't.sender_id = any($2) or t.recipient_id = any($2)', v_ids, true, 'sender_id', v_dry));

  v_stats := v_stats || jsonb_build_object('gift_transactions',
    public.admin_reset_delete(v_run, 'gift_transactions',
      '(t.sender_id = any($2) or t.recipient_id = any($2))'
      || case when p_purge_shared then '' else
           ' and not exists (select 1 from public.coin_ledger cl'
         || '   where cl.gift_transaction_id = t.id and not (cl.user_id = any($2)))'
         end,
      v_ids, true, 'sender_id', v_dry));

  if p_purge_shared and not v_dry then
    -- Tam silmede alıcının defter bağı da koparılır (geri alınamaz).
    update public.coin_ledger cl set gift_transaction_id = null
     where cl.gift_transaction_id in (
       select g.id from public.gift_transactions g
        where g.sender_id = any(v_ids) or g.recipient_id = any(v_ids));
  end if;

  v_stats := v_stats || jsonb_build_object('private_photo_purchases',
    public.admin_reset_delete(v_run, 'private_photo_purchases',
      't.buyer_id = any($2)' ||
      case when p_purge_shared then ' or t.seller_id = any($2)' else '' end,
      v_ids, true, 'buyer_id', v_dry));

  v_stats := v_stats || jsonb_build_object('private_photos',
    public.admin_reset_delete(v_run, 'private_photos',
      't.seller_id = any($2) and (t.buyer_id is null or t.buyer_id = any($2))'
      || case when p_purge_shared then '' else
           ' and not exists (select 1 from public.private_photo_purchases pp'
         || '   where pp.photo_id = t.id and not (pp.buyer_id = any($2)))'
         || ' and not exists (select 1 from public.coin_ledger cl'
         || '   where cl.private_photo_id = t.id and not (cl.user_id = any($2)))'
         end,
      v_ids, true, 'seller_id', v_dry));

  -- call_voice_unlocks ve calls silmeleri 4g'nin defter temizliğinden sonra
  -- yapılır (coin_ledger.call_voice_unlock_id / call_charges.call_id RESTRICT).

  ---------------------------------------------------------------------------
  -- 4g) Finans: defter -> kazanç -> çekim -> görev -> ödeme -> ücret -> çağrı
  ---------------------------------------------------------------------------
  -- Yöneticinin kendi defter satırları en önce düşer: aksi halde ödemeye,
  -- hediyeye, ücrete ve görev ödülüne bakan RESTRICT bağları üst tabloları
  -- silinemez hâle getirir (canlı ilk denemede 23503 verildi).
  if not v_dry then
    v_notes := v_notes || jsonb_build_object('detach_ledger_head',
      public.admin_reset_detach_ledger('t.user_id = any($1)', v_ids));
  end if;
  v_stats := v_stats || jsonb_build_object('coin_ledger_admin',
    public.admin_reset_delete(v_run, 'coin_ledger', 't.user_id = any($2)', v_ids, true, 'user_id', v_dry));

  v_stats := v_stats || jsonb_build_object('earnings_releases',
    public.admin_reset_delete(v_run, 'earnings_releases', 't.user_id = any($2)', v_ids, true, 'user_id', v_dry));
  v_stats := v_stats || jsonb_build_object('commission_ledger',
    public.admin_reset_delete(v_run, 'commission_ledger', 't.callee_id = any($2)', v_ids, true, 'callee_id', v_dry));
  v_stats := v_stats || jsonb_build_object('earnings_ledger',
    public.admin_reset_delete(v_run, 'earnings_ledger', 't.user_id = any($2)', v_ids, true, 'user_id', v_dry));
  v_stats := v_stats || jsonb_build_object('earnings_clawbacks',
    public.admin_reset_delete(v_run, 'earnings_clawbacks',
      't.earner_id = any($2) or t.caller_id = any($2)', v_ids, true, 'earner_id', v_dry));
  v_stats := v_stats || jsonb_build_object('withdrawal_events',
    public.admin_reset_delete(v_run, 'withdrawal_events',
      't.user_id = any($2) or t.actor_id = any($2)', v_ids, true, 'user_id', v_dry));
  v_stats := v_stats || jsonb_build_object('withdrawal_requests',
    public.admin_reset_delete(v_run, 'withdrawal_requests', 't.user_id = any($2)', v_ids, true, 'user_id', v_dry));
  v_stats := v_stats || jsonb_build_object('payout_methods',
    public.admin_reset_delete(v_run, 'payout_methods', 't.user_id = any($2)', v_ids, true, 'user_id', v_dry));
  v_stats := v_stats || jsonb_build_object('earnings_wallets',
    public.admin_reset_delete(v_run, 'earnings_wallets', 't.user_id = any($2)', v_ids, true, 'user_id', v_dry));

  v_rules := array[
    ['task_reward_ledger', 't.user_id = any($2)'],
    ['task_submission_evidence',
      't.user_id = any($2) or t.submission_id in (select s.id from public.task_submissions s where s.user_id = any($2))'],
    ['task_reviews',
      't.submission_id in (select s.id from public.task_submissions s where s.user_id = any($2))'
      || case when p_purge_shared then ' or t.reviewer_id = any($2)' else '' end],
    ['task_appeals', 't.user_id = any($2)'],
    ['task_fraud_flags', 't.user_id = any($2)'],
    ['task_submissions', 't.user_id = any($2)'],
    ['task_user_progress', 't.user_id = any($2)'],
    ['task_daily_limits', 't.user_id = any($2)'],
    ['task_referral_attributions', '(t.inviter_id = any($2) ' || v_pair || ' t.invitee_id = any($2))'],
    ['referral_rewards', 't.inviter_user_id = any($2)'],
    ['referral_risk_events', 't.user_id = any($2)']
  ];
  for v_pass in 1 .. coalesce(array_length(v_rules, 1), 0) loop
    v_stats := v_stats || jsonb_build_object(
      v_rules[v_pass][1], public.admin_reset_delete(v_run, v_rules[v_pass][1], v_rules[v_pass][2], v_ids, true, null, v_dry));
  end loop;

  -- coin_ledger <-> task_rewards döngüsü: bağ koparılır, sonra o ödüllerin
  -- defter satırları düşer, en son task_rewards kendisi gider.
  if not v_dry then
    v_notes := v_notes || jsonb_build_object('detach_task_reward_ledger',
      public.admin_reset_detach_ledger(
        't.task_reward_id in (select tr.id from public.task_rewards tr where tr.user_id = any($1))', v_ids));
  end if;
  v_stat := public.admin_reset_delete(v_run, 'coin_ledger',
    't.task_reward_id in (select tr.id from public.task_rewards tr where tr.user_id = any($2))',
    v_ids, true, 'user_id', v_dry);
  v_stats := v_stats || jsonb_build_object('coin_ledger_task_rewards', v_stat);
  v_stats := v_stats || jsonb_build_object('task_rewards',
    public.admin_reset_delete(v_run, 'task_rewards', 't.user_id = any($2)', v_ids, true, 'user_id', v_dry));

  v_stats := v_stats || jsonb_build_object('coin_lot_allocations',
    public.admin_reset_delete(v_run, 'coin_lot_allocations',
      't.caller_id = any($2)
       or t.lot_payment_id in (select pp.id from public.payments pp where pp.user_id = any($2))
       or t.spend_ledger_id in (select cl.id from public.coin_ledger cl where cl.user_id = any($2))',
      v_ids, true, 'caller_id', v_dry));

  if not v_dry then
    -- calls.call_charge_id (RESTRICT) yalnızca silinecek çağrıların bağı için
    -- koparılır; korunan çağrılar ücret kaydına bağlı kalır.
    update public.calls c set call_charge_id = null
     where c.call_charge_id is not null
       and (c.caller_id = any(v_ids) or c.callee_id = any(v_ids))
       and not exists (select 1 from public.call_charges cc
                        join public.coin_ledger cl on cl.call_charge_id = cc.id
                       where cc.call_id = c.id and not (cl.user_id = any(v_ids)))
       and not exists (select 1 from public.call_charges cc2
                        join public.earnings_ledger el on el.call_charge_id = cc2.id
                       where cc2.call_id = c.id and not (el.user_id = any(v_ids)));
    get diagnostics n = row_count;
    v_notes := v_notes || jsonb_build_object('calls_charge_link_cleared', n);
  end if;

  v_stats := v_stats || jsonb_build_object('call_charges',
    public.admin_reset_delete(v_run, 'call_charges',
      '(t.caller_id = any($2) or t.callee_id = any($2))'
      || case when p_purge_shared then '' else
           ' and not exists (select 1 from public.coin_ledger cl'
         || '   where cl.call_charge_id = t.id and not (cl.user_id = any($2)))'
         || ' and not exists (select 1 from public.earnings_ledger el'
         || '   where el.call_charge_id = t.id and not (el.user_id = any($2)))'
         end,
      v_ids, true, 'caller_id', v_dry));

  -- Ses açmaları: defter satırları düştükten sonra silinebilir.
  v_stats := v_stats || jsonb_build_object('call_voice_unlocks',
    public.admin_reset_delete(v_run, 'call_voice_unlocks',
      't.user_id = any($2) or t.call_id in (select c.id from public.calls c'
      || '   where c.caller_id = any($2) and c.callee_id = any($2))',
      v_ids, true, 'user_id', v_dry));

  -- Çağrılar: ücreti kalan (gerçek kullanıcının parasal kanıtı olan) çağrılar
  -- dokunulmaz kalır; çağrı satırı silinemiyorsa sohbet/arama geçmişi korunur.
  v_stats := v_stats || jsonb_build_object('calls',
    public.admin_reset_delete(v_run, 'calls',
      '(t.caller_id = any($2) or t.callee_id = any($2))'
      || case when p_purge_shared then '' else
           ' and not exists (select 1 from public.call_charges cc'
         || '   where cc.call_id = t.id)'
         || ' and not exists (select 1 from public.gift_transactions g'
         || '   join public.coin_ledger cl2 on cl2.gift_transaction_id = g.id'
         || '   where g.call_id = t.id and not (cl2.user_id = any($2)))'
         || ' and not exists (select 1 from public.call_voice_unlocks vu'
         || '   where vu.call_id = t.id and not (vu.user_id = any($2)))'
         end,
      v_ids, true, 'caller_id', v_dry));

  -- Ödemeler TAMAMI silinir (kullanıcı kararı): önce ödemeye bakan defter
  -- satırları, sahibinden bağımsız olarak koparılır/silinir.
  if not v_dry then
    v_notes := v_notes || jsonb_build_object('detach_payment_ledger',
      public.admin_reset_detach_ledger(
        't.payment_id in (select pp.id from public.payments pp where pp.user_id = any($1))', v_ids));
    delete from public.coin_ledger cl
     where cl.payment_id in (select pp.id from public.payments pp where pp.user_id = any(v_ids));
    get diagnostics n = row_count;
    v_stats := v_stats || jsonb_build_object('coin_ledger_payment_links', jsonb_build_object('deleted', n));
  else
    select count(*) into n from public.coin_ledger cl
     where cl.payment_id in (select pp.id from public.payments pp where pp.user_id = any(v_ids));
    v_stats := v_stats || jsonb_build_object('coin_ledger_payment_links', jsonb_build_object('would_delete', n));
  end if;

  v_rules := array[
    ['payment_fee_entries', 't.payment_id in (select pp.id from public.payments pp where pp.user_id = any($2))'],
    ['payment_events', 't.payment_id in (select pp.id from public.payments pp where pp.user_id = any($2))'],
    ['payment_refunds', 't.payment_id in (select pp.id from public.payments pp where pp.user_id = any($2))']
  ];
  for v_pass in 1 .. coalesce(array_length(v_rules, 1), 0) loop
    v_stats := v_stats || jsonb_build_object(
      v_rules[v_pass][1], public.admin_reset_delete(v_run, v_rules[v_pass][1], v_rules[v_pass][2], v_ids, true, null, v_dry));
  end loop;

  v_stats := v_stats || jsonb_build_object('payments',
    public.admin_reset_delete(v_run, 'payments', 't.user_id = any($2)', v_ids, true, 'user_id', v_dry));

  -- Defterin kalan satırları (üst tablolar düştükten sonra) ikinci geçişte.
  if not v_dry then
    v_notes := v_notes || jsonb_build_object('detach_ledger_tail',
      public.admin_reset_detach_ledger('t.user_id = any($1)', v_ids));
  end if;
  v_stats := v_stats || jsonb_build_object('coin_ledger_admin_tail',
    public.admin_reset_delete(v_run, 'coin_ledger', 't.user_id = any($2)', v_ids, true, 'user_id', v_dry));

  ---------------------------------------------------------------------------
  -- 4h) Ajans
  ---------------------------------------------------------------------------
  for v_ag in select a.id, a.name, a.slug from public.agencies a where a.owner_user_id = any(v_ids)
  loop
    select exists (
      select 1 from (
        select m.user_id as uid from public.agency_members m where m.agency_id = v_ag.id
        union all select rep.user_id from public.agency_representatives rep where rep.agency_id = v_ag.id
        union all select cm.creator_user_id from public.agency_creator_memberships cm where cm.agency_id = v_ag.id
        union all select cl.creator_user_id from public.agency_commission_ledger cl where cl.agency_id = v_ag.id
        union all select ev.referred_user_id from public.agency_referral_events ev where ev.agency_id = v_ag.id
        union all select ap.applicant_user_id from public.agency_applications ap where ap.agency_id = v_ag.id
      ) u where not (u.uid = any(v_ids))
    ) into v_foreign;

    if v_foreign and not p_purge_shared then
      -- agencies.owner_user_id NOT NULL: sahiplik ajandaki gerçek bir
      -- kullanıcıya devredilir ( creator üyelik > temsilci > üye ).
      if not v_dry then
        select coalesce(
          (select cm.creator_user_id from public.agency_creator_memberships cm
            where cm.agency_id = v_ag.id and not (cm.creator_user_id = any(v_ids))
            order by cm.accepted_at nulls last limit 1),
          (select rp.user_id from public.agency_representatives rp
            where rp.agency_id = v_ag.id and not (rp.user_id = any(v_ids)) limit 1),
          (select m.user_id from public.agency_members m
            where m.agency_id = v_ag.id and not (m.user_id = any(v_ids)) limit 1)
        ) into v_new_owner;

        if v_new_owner is not null then
          update public.agencies
             set owner_user_id = v_new_owner, updated_at = now()
           where id = v_ag.id;
          v_notes := v_notes || jsonb_build_object(
            'agency_owner_transferred:' || coalesce(v_ag.slug, v_ag.name), v_new_owner);
        else
          v_notes := v_notes || jsonb_build_object(
            'agency_owner_kept:' || coalesce(v_ag.slug, v_ag.name),
            'ajansda devredilecek gerçek kullanıcı yok');
        end if;
      end if;
    else
      v_stats := v_stats || jsonb_build_object('agency',
        public.admin_reset_delete(v_run, 'agencies',
          't.id = ' || quote_literal(v_ag.id::text), v_ids, true, 'owner_user_id', v_dry));
    end if;

    -- Ajans gerçek kullanıcı barındırıyorsa (güvenli mod) ajans iş kayıtları
    -- kalır, yalnızca yöneticiye bağlı satırlar düşer.
    if v_foreign and not p_purge_shared then
      v_rules := array[
        ['agency_commission_ledger', 't.creator_user_id = any($2)'],
        ['agency_referral_events', 't.referred_user_id = any($2)'],
        ['agency_referral_attributions', 't.referred_user_id = any($2)'],
        ['agency_creator_memberships', 't.creator_user_id = any($2)'],
        ['agency_members', 't.user_id = any($2)'],
        ['agency_representatives', 't.user_id = any($2)'],
        ['agency_applications', 't.applicant_user_id = any($2)']
      ];
    else
      v_rules := array[
        ['agency_wallet_transactions', 't.agency_id = ' || quote_literal(v_ag.id::text)],
        ['agency_payout_events', 't.agency_id = ' || quote_literal(v_ag.id::text)],
        ['agency_payouts', 't.agency_id = ' || quote_literal(v_ag.id::text)],
        ['agency_commission_ledger',
          't.agency_id = ' || quote_literal(v_ag.id::text) || ' or t.creator_user_id = any($2)'],
        ['agency_referral_events',
          't.agency_id = ' || quote_literal(v_ag.id::text) || ' or t.referred_user_id = any($2)'],
        ['agency_referral_attributions',
          't.agency_id = ' || quote_literal(v_ag.id::text) || ' or t.referred_user_id = any($2)'],
        ['agency_referral_codes', 't.agency_id = ' || quote_literal(v_ag.id::text)],
        ['agency_campaigns', 't.agency_id = ' || quote_literal(v_ag.id::text)],
        ['agency_creator_memberships',
          't.agency_id = ' || quote_literal(v_ag.id::text) || ' or t.creator_user_id = any($2)'],
        ['agency_members', 't.agency_id = ' || quote_literal(v_ag.id::text) || ' or t.user_id = any($2)'],
        ['agency_representatives', 't.agency_id = ' || quote_literal(v_ag.id::text) || ' or t.user_id = any($2)'],
        ['agency_applications',
          't.agency_id = ' || quote_literal(v_ag.id::text) || ' or t.applicant_user_id = any($2)'],
        ['agency_agreements', 't.agency_id = ' || quote_literal(v_ag.id::text)],
        ['agency_payout_profiles', 't.agency_id = ' || quote_literal(v_ag.id::text)]
      ];
    end if;
    for v_pass in 1 .. coalesce(array_length(v_rules, 1), 0) loop
      v_stats := v_stats || jsonb_build_object(
        v_rules[v_pass][1], public.admin_reset_delete(v_run, v_rules[v_pass][1], v_rules[v_pass][2], v_ids, true, null, v_dry));
    end loop;
  end loop;

  v_stats := v_stats || jsonb_build_object('creator_performance_daily',
    public.admin_reset_delete(v_run, 'creator_performance_daily',
      't.creator_user_id = any($2)', v_ids, true, 'creator_user_id', v_dry));
  v_stats := v_stats || jsonb_build_object('finance_reports',
    public.admin_reset_delete(v_run, 'finance_reports', 't.created_by = any($2)', v_ids, true, null, v_dry));

  ---------------------------------------------------------------------------
  -- 4i) Son süpürme: user_id sütunu olan ve ele alınmayan tablolar
  ---------------------------------------------------------------------------
  for v_pass in 1..3 loop
    for v_q in
      select c.relname::text as tbl
        from pg_class c
        join pg_namespace ns on ns.oid = c.relnamespace
       where ns.nspname = 'public'
         and c.relkind = 'r'
         and exists (select 1 from pg_attribute a
                      where a.attrelid = c.oid and a.attname = 'user_id'
                        and a.attnum > 0 and not a.attisdropped)
         and c.relname not in (
           'profiles', 'profiles_private', 'admin_members', 'admin_member_permissions',
           'admin_deleted_users', 'admin_deleted_media_jobs', 'admin_reset_archive',
           'self_deleted_users',
           'account_deletions', 'media_purge_queue', 'official_accounts', 'invite_codes',
           'kyc_documents', 'kyc_verifications', 'age_verifications',
           'legal_policy_acceptances', 'agreement_acceptances', 'content_consent_acceptances',
           'coin_wallets', 'payments', 'coin_ledger', 'call_charges', 'calls',
           'commission_ledger', 'earnings_ledger', 'earnings_releases', 'earnings_wallets',
           'earnings_clawbacks', 'withdrawal_requests', 'withdrawal_events', 'payout_methods',
           'task_rewards', 'task_reward_ledger', 'task_submissions', 'task_submission_evidence',
           'task_reviews', 'task_appeals', 'task_fraud_flags', 'gift_transactions',
           'gift_broadcasts', 'private_photos', 'private_photo_purchases', 'conversations',
           'conversation_participants', 'messages', 'weekly_wealth_archives', 'agencies',
           'agency_applications'
         )
       order by c.relname
    loop
      v_stat := public.admin_reset_delete(v_run, v_q.tbl, 't.user_id = any($2)', v_ids, false, 'user_id', v_dry);
      if v_stat ? 'error' then
        v_notes := v_notes || jsonb_build_object('sweep_err:' || v_q.tbl, left(v_stat ->> 'error', 160));
      elsif coalesce((v_stat ->> case when v_dry then 'would_delete' else 'deleted' end)::int, 0) > 0 then
        v_stats := v_stats || jsonb_build_object('sweep:' || v_q.tbl, v_stat);
      end if;
    end loop;
  end loop;

  ---------------------------------------------------------------------------
  -- 4j) Cüzdan sıfırlama (satır kalır, bakiye sıfırlanır)
  ---------------------------------------------------------------------------
  if v_dry then
    select count(*) into n from public.coin_wallets w
     where w.user_id = any(v_ids)
       and (w.purchased_coins <> 0 or w.bonus_coins <> 0 or w.spent_coins <> 0);
    v_stats := v_stats || jsonb_build_object('coin_wallets', jsonb_build_object('would_zero', n));
  else
    update public.coin_wallets
       set purchased_coins = 0, bonus_coins = 0, spent_coins = 0, updated_at = now()
     where user_id = any(v_ids);
    get diagnostics n = row_count;
    v_stats := v_stats || jsonb_build_object('coin_wallets', jsonb_build_object('zeroed', n));
  end if;

  perform set_config('app.erasure', 'off', true);

  ---------------------------------------------------------------------------
  -- 4k) Doğrulama: kalanlar
  ---------------------------------------------------------------------------
  select jsonb_build_object(
    'profiles', (select count(*) from public.profiles p where p.id = any(v_ids)),
    'admin_access', (select count(*) from public.admin_members m where m.user_id = any(v_ids)),
    'coin_balance', (select coalesce(sum(total_coins), 0) from public.coin_wallets w where w.user_id = any(v_ids)),
    'payments', (select count(*) from public.payments x where x.user_id = any(v_ids)),
    'coin_ledger', (select count(*) from public.coin_ledger x where x.user_id = any(v_ids)),
    'task_rewards', (select count(*) from public.task_rewards x where x.user_id = any(v_ids)),
    'earnings_ledger', (select count(*) from public.earnings_ledger x where x.user_id = any(v_ids)),
    'calls_touched', (select count(*) from public.calls x where x.caller_id = any(v_ids) or x.callee_id = any(v_ids)),
    'call_charges_left', (select count(*) from public.call_charges x where x.caller_id = any(v_ids) or x.callee_id = any(v_ids)),
    'gift_transactions_left', (select count(*) from public.gift_transactions x where x.sender_id = any(v_ids) or x.recipient_id = any(v_ids)),
    'feed_posts', (select count(*) from public.feed_posts x where x.user_id = any(v_ids)),
    'notifications', (select count(*) from public.notifications x where x.user_id = any(v_ids)),
    'visitor_sessions', (select count(*) from public.visitor_sessions x where x.user_id = any(v_ids)),
    'chat_threads', (select count(*) from public.conversation_participants x where x.user_id = any(v_ids)),
    'admin_messages', (select count(*) from public.messages x where x.sender_id = any(v_ids)),
    'devices', (select count(*) from public.push_devices x where x.user_id = any(v_ids))
  ) into v_stat;
  v_notes := v_notes || jsonb_build_object('remaining', v_stat);

  return jsonb_build_object('summary', v_stats, 'notes', v_notes);
end;
$$;

comment on function public.admin_reset_test_accounts(text[], uuid[], boolean, text, boolean) is
  'Admin/test hesaplarini sifirlar. Varsayilan guvenli mod + dry-run; silmek icin p_confirm => RESET ve p_dry_run => false.';

revoke all on function public.admin_reset_test_accounts(text[], uuid[], boolean, text, boolean)
  from public, anon, authenticated;
grant execute on function public.admin_reset_test_accounts(text[], uuid[], boolean, text, boolean)
  to service_role;

-- Versiyon envanteri
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228360000', 'admin_reset_test_accounts')
on conflict (version) do update set name = excluded.name;

commit;
