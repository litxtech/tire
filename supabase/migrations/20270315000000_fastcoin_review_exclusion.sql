-- Fastcoin satıcı (seller) tanıtım/duyuru iletileri inceleme (review) hesabına
-- gönderilmez. İnceleme hesabı x@litxtech.com (kullanıcı adı "review") ve
-- aktif feed_safe_viewers kayıtlarıdır.
--
-- * seller_review_account(p_user_id): inceleme hesabı mı?
-- * seller_audience_ok: inceleme hesabı kitleye dahil değildir.
-- * seller_campaign_enqueue: kuyruğa inceleme hesabı eklenmez.
-- * seller_onboarding_welcome: inceleme hesabına karşılama yazılmaz.
-- * seller_deliver: 'welcome' / 'broadcast' türü iletiler inceleme hesabına
--   hiçbir yoldan yazılmaz (kuyrukta kalmış eski kayıtlar dahil).
-- * Daha önce inceleme hesabına gitmiş tanıtım/duyuru verileri temizlenir.

begin;

create or replace function public.seller_review_account(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_user_id is not null
    and (
      exists (
        select 1
        from public.feed_safe_viewers v
        where v.user_id = p_user_id
          and v.active
      )
      or exists (
        select 1
        from auth.users u
        where u.id = p_user_id
          and (
            lower(coalesce(u.email, '')) = 'x@litxtech.com'
            or lower(coalesce(u.raw_user_meta_data ->> 'username', '')) = 'review'
          )
      )
    );
$$;

revoke all on function public.seller_review_account(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.seller_audience_ok(p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (
    select 1
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    where p.id = p_user_id
      and pp.status = 'active'
      and pp.onboarding_completed
      and not exists (select 1 from public.sellers s where s.user_id = p.id)
      and not exists (select 1 from public.official_accounts oa where oa.user_id = p.id)
      and not public.account_is_agency_identity(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
      and not public.account_is_agency_personal_subaccount(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
      and not public.seller_review_account(p.id)
  );
$function$;

CREATE OR REPLACE FUNCTION public.seller_campaign_enqueue(p_seller_id uuid, p_body text, p_offer jsonb DEFAULT NULL::jsonb, p_audience text DEFAULT 'all'::text, p_gender text DEFAULT 'all'::text, p_user_ids uuid[] DEFAULT NULL::uuid[], p_sent_by uuid DEFAULT NULL::uuid, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_audience text := coalesce(nullif(btrim(coalesce(p_audience, '')), ''), 'all');
  v_gender text := coalesce(nullif(btrim(coalesce(p_gender, '')), ''), 'all');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_ids uuid[];
  v_offer jsonb;
  v_campaign_id uuid;
  v_queued integer := 0;
begin
  if not exists (
    select 1 from public.sellers s where s.id = p_seller_id and s.active
  ) then
    if exists (select 1 from public.sellers s where s.id = p_seller_id) then
      raise exception 'seller_inactive' using errcode = 'P0001';
    end if;
    raise exception 'seller_not_found' using errcode = 'P0002';
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  if v_audience not in ('all', 'new', 'selected') then
    raise exception 'invalid_audience' using errcode = '22023';
  end if;

  if v_gender not in ('all', 'female', 'male') then
    raise exception 'invalid_gender' using errcode = '22023';
  end if;

  if v_audience = 'selected' then
    select array_agg(distinct x)
      into v_ids
      from unnest(coalesce(p_user_ids, '{}'::uuid[])) as x
     where x is not null;

    if v_ids is null or cardinality(v_ids) = 0 then
      raise exception 'no_recipients' using errcode = '22023';
    end if;

    if cardinality(v_ids) > 2000 then
      raise exception 'too_many_recipients' using errcode = '22023';
    end if;
  end if;

  if p_offer is null then
    v_offer := public.seller_offer_json(p_seller_id);
  else
    if jsonb_typeof(p_offer) <> 'object'
       or jsonb_typeof(p_offer -> 'packages') is distinct from 'array' then
      raise exception 'invalid_offer' using errcode = '22023';
    end if;

    if jsonb_array_length(p_offer -> 'packages') not between 1 and 20 then
      raise exception 'invalid_offer' using errcode = '22023';
    end if;

    v_offer := public.seller_custom_offer_json(p_seller_id, p_offer -> 'packages');
  end if;

  if v_offer is null then
    raise exception 'invalid_offer' using errcode = '22023';
  end if;

  if coalesce(jsonb_array_length(case when jsonb_typeof(v_offer -> 'packages') = 'array'
                                       then v_offer -> 'packages' else '[]'::jsonb end), 0) = 0
     or coalesce(jsonb_array_length(case when jsonb_typeof(v_offer -> 'methods') = 'array'
                                          then v_offer -> 'methods' else '[]'::jsonb end), 0) = 0 then
    raise exception 'invalid_offer' using errcode = '22023';
  end if;

  insert into public.seller_campaigns (
    seller_id, body, offer, audience, gender, reason, created_by
  )
  values (
    p_seller_id, v_body, v_offer, v_audience, v_gender,
    nullif(btrim(coalesce(p_reason, '')), ''), p_sent_by
  )
  returning id into v_campaign_id;

  insert into public.seller_broadcast_queue (campaign_id, seller_id, user_id)
  select v_campaign_id, p_seller_id, p.id
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where pp.status = 'active'
    and pp.onboarding_completed
    and not exists (select 1 from public.sellers s where s.user_id = p.id)
    and not exists (select 1 from public.official_accounts oa where oa.user_id = p.id)
    and not public.account_is_agency_identity(
      p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
    )
    and not public.account_is_agency_personal_subaccount(
      p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
    )
    and not public.seller_review_account(p.id)
    and (v_gender = 'all' or p.gender = v_gender)
    and (
      case v_audience
        when 'selected' then p.id = any(v_ids)
        when 'new' then not exists (
          select 1 from public.seller_message_log l
          where l.seller_id = p_seller_id
            and l.target_user_id = p.id
            and l.kind in ('welcome', 'broadcast')
        )
        else true
      end
    )
  on conflict (campaign_id, user_id) do nothing;

  get diagnostics v_queued = row_count;

  if v_queued = 0 then
    raise exception 'no_recipients' using errcode = 'P0001';
  end if;

  update public.seller_campaigns
     set recipient_count = v_queued
   where id = v_campaign_id;

  return jsonb_build_object(
    'campaign_id', v_campaign_id,
    'queued', v_queued,
    'audience', v_audience,
    'gender', v_gender
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.seller_onboarding_welcome(p_user_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_first text;
  v_status public.account_status;
  v_name text;
  v_seller record;
  v_body text;
  v_delivered record;
  v_count integer := 0;
begin
  if p_user_id is null then
    return 0;
  end if;

  -- İnceleme (review) hesabına satıcı tanıtım/karşılama mesajı gönderilmez.
  if public.seller_review_account(p_user_id) then
    return 0;
  end if;

  select p.first_name, pp.status
    into v_first, v_status
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
   where p.id = p_user_id;

  if not found or v_status <> 'active' then
    return 0;
  end if;

  -- Satıcı hesapları, resmî hesaplar, ajans kimliği ve ajans alt hesapları hariç.
  if exists (select 1 from public.sellers s where s.user_id = p_user_id) then
    return 0;
  end if;
  if exists (select 1 from public.official_accounts oa where oa.user_id = p_user_id) then
    return 0;
  end if;
  if public.account_is_agency_identity(
       p_user_id, (select u.raw_user_meta_data from auth.users u where u.id = p_user_id)
     ) then
    return 0;
  end if;
  if public.account_is_agency_personal_subaccount(
       p_user_id, (select u.raw_user_meta_data from auth.users u where u.id = p_user_id)
     ) then
    return 0;
  end if;

  v_name := coalesce(nullif(btrim(coalesce(v_first, '')), ''), 'there');

  for v_seller in
    select s.id, s.user_id, s.display_name, s.welcome_body
    from public.sellers s
    where s.active
      and s.promo_enabled
      and s.welcome_body is not null
    order by s.sort_order, s.created_at
  loop
    v_body := trim(replace(replace(v_seller.welcome_body, '{name}', v_name), '{seller}', v_seller.display_name));

    if char_length(v_body) = 0 or char_length(v_body) > 4000 then
      continue;
    end if;

    select * into v_delivered
    from public.seller_deliver(
      v_seller.id, p_user_id, v_body, 'welcome', 'promo',
      public.seller_offer_json(v_seller.id), null, v_seller.user_id, true
    );

    if v_delivered.delivered_message_id is null then
      continue;
    end if;

    v_count := v_count + 1;

    if public.notifications_enabled(p_user_id, 'system') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, data
      )
      values (
        p_user_id,
        'system',
        v_seller.user_id,
        'seller_welcome',
        v_seller.id,
        jsonb_build_object(
          'source', 'seller_welcome',
          'seller_id', v_seller.id::text,
          'title', v_seller.display_name,
          'body', left(v_body, 180),
          'deep_link', '/chat/' || v_delivered.delivered_conversation_id::text,
          'conversation_id', v_delivered.delivered_conversation_id::text,
          'message_id', v_delivered.delivered_message_id::text
        )
      );
    end if;
  end loop;

  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.seller_deliver(p_seller_id uuid, p_target uuid, p_body text, p_kind text DEFAULT 'manual'::text, p_template text DEFAULT NULL::text, p_offer jsonb DEFAULT NULL::jsonb, p_order_id uuid DEFAULT NULL::uuid, p_sent_by uuid DEFAULT NULL::uuid, p_dedupe boolean DEFAULT false)
 RETURNS TABLE(delivered_message_id uuid, delivered_conversation_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_seller public.sellers;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_kind text := coalesce(nullif(btrim(coalesce(p_kind, '')), ''), 'manual');
  v_template text := coalesce(nullif(btrim(coalesce(p_template, '')), ''), v_kind);
  v_pair_key text;
  v_conv uuid;
  v_msg uuid;
  v_log uuid;
begin
  if p_seller_id is null or p_target is null then
    return;
  end if;

  select * into v_seller from public.sellers s where s.id = p_seller_id;
  if not found or p_target = v_seller.user_id then
    return;
  end if;

  -- İnceleme (review) hesabına satıcı tanıtım/duyuru iletisi yazılmaz.
  if v_kind in ('welcome', 'broadcast')
     and public.seller_review_account(p_target) then
    return;
  end if;

  if v_kind not in ('welcome', 'manual', 'broadcast', 'reply', 'system') then
    return;
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    return;
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = p_target and b.blocked_id = v_seller.user_id)
       or (b.blocker_id = v_seller.user_id and b.blocked_id = p_target)
  ) then
    return;
  end if;

  -- Karşılama tekillik kaydı: aynı satıcıdan ikinci karşılama yazılmaz.
  if p_dedupe then
    insert into public.seller_message_log (seller_id, target_user_id, kind, template)
    values (p_seller_id, p_target, 'welcome', v_template)
    on conflict (seller_id, target_user_id, template) where kind = 'welcome' do nothing
    returning id into v_log;

    if v_log is null then
      return;
    end if;
  else
    insert into public.seller_message_log (
      seller_id, target_user_id, kind, template, order_id, sent_by
    )
    values (p_seller_id, p_target, v_kind, v_template, p_order_id, p_sent_by)
    returning id into v_log;
  end if;

  v_pair_key := least(p_target::text, v_seller.user_id::text)
                || ':'
                || greatest(p_target::text, v_seller.user_id::text);

  insert into public.conversations (pair_key, created_by)
  values (v_pair_key, v_seller.user_id)
  on conflict (pair_key) do update
    set updated_at = now()
  returning id into v_conv;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conv, v_seller.user_id),
         (v_conv, p_target)
  on conflict do nothing;

  insert into public.messages (
    conversation_id, sender_id, client_id, body, kind, created_at, seller_offer
  )
  values (
    v_conv, v_seller.user_id, gen_random_uuid(), v_body, 'text', now(), p_offer
  )
  returning id into v_msg;

  insert into public.message_receipts (message_id, user_id)
  values (v_msg, v_seller.user_id),
         (v_msg, p_target)
  on conflict do nothing;

  update public.message_receipts
     set delivered_at = coalesce(delivered_at, now()),
         read_at = coalesce(read_at, now())
   where message_id = v_msg
     and user_id = v_seller.user_id;

  update public.conversations
     set last_message_at = (
           select created_at from public.messages where id = v_msg
         ),
         last_message_preview = left(regexp_replace(v_body, '\s+', ' ', 'g'), 140),
         last_message_kind = 'text'
   where id = v_conv;

  update public.seller_message_log
     set message_id = v_msg
     where id = v_log;

  return query select v_msg, v_conv;
end;
$function$;

-- Daha önce inceleme hesabına gitmiş satıcı tanıtım/duyuru verilerini temizle.
delete from public.notifications n
where public.seller_review_account(n.user_id)
  and (
    n.entity_type in ('seller_welcome', 'seller_broadcast')
    or n.data ->> 'source' in ('seller_welcome', 'seller_broadcast')
  );

delete from public.seller_broadcast_queue q
where public.seller_review_account(q.user_id);

delete from public.seller_message_log l
where public.seller_review_account(l.target_user_id);

delete from public.conversations c
where exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = c.id
      and public.seller_review_account(cp.user_id)
  )
  and exists (
    select 1
    from public.conversation_participants cp2
    join public.sellers s on s.user_id = cp2.user_id
    where cp2.conversation_id = c.id
  );

revoke all on function public.seller_audience_ok(uuid) from public, anon, authenticated;
revoke all on function public.seller_campaign_enqueue(uuid, text, jsonb, text, text, uuid[], uuid, text) from public, anon, authenticated;
revoke all on function public.seller_onboarding_welcome(uuid) from public, anon, authenticated;
revoke all on function public.seller_deliver(uuid, uuid, text, text, text, jsonb, uuid, uuid, boolean) from public, anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20270315000000', 'fastcoin_review_exclusion', array['select 1'])
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';
