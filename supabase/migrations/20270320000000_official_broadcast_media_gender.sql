-- Resmî toplu mesaj (uygulama içi "Toplu Mesaj" ekranı):
--   * hedef kitle filtresi olarak cinsiyet listesi (kadınlar / erkekler ayrı ayrı)
--   * kampanya eki: resim ve video (en fazla 20; yalnız yönetici onaylı https adres)
--   * teslimat: her alıcıya ayrı bire bir sohbet (grup kurulmaz), ekli mesaj desteği
-- Eski metin akışı (admin_official_broadcast_create, official_deliver 5 argüman)
-- varsayılan p_attachments = '[]' sayesinde aynen çalışmaya devam eder.
begin;

-- 1) Kampanya eki sütunu
alter table public.official_broadcasts
  add column if not exists attachments jsonb not null default '[]'::jsonb;

alter table public.official_broadcasts
  drop constraint if exists official_broadcasts_attachments_shape_check;
alter table public.official_broadcasts
  add constraint official_broadcasts_attachments_shape_check
  check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 20);

-- 2) Hedef kitle: cinsiyet listesi filtresi (kadınlar / erkekler / herkes)
CREATE OR REPLACE FUNCTION public.official_broadcast_audience(p_audience text DEFAULT 'all'::text, p_user_ids uuid[] DEFAULT NULL::uuid[], p_filters jsonb DEFAULT '{}'::jsonb)
 RETURNS TABLE(user_id uuid, eligible boolean, reason text, last_seen_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with official as (
    select public.official_account_user('sigo') as id
  ),
  base as (
    select
      p.id as user_id,
      pp.status::text as status,
      pp.role::text as role,
      lower(btrim(p.country_code::text)) as country_code,
      lower(coalesce(pp.language, '')) as language,
      lower(btrim(p.gender)) as gender,
      up.last_seen_at,
      exists (
        select 1 from public.admin_members am where am.user_id = p.id
      ) as is_admin,
      exists (
        select 1
        from public.blocks b cross join official o
        where (b.blocker_id = o.id and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = o.id)
      ) as is_blocked
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    cross join official o
    where o.id is not null
      and p.id <> o.id
  ),
  wanted as (
    select b.*
    from base b
    where (
      case lower(coalesce(nullif(btrim(p_audience), ''), 'all'))
        when 'selected' then b.user_id = any (coalesce(p_user_ids, '{}'::uuid[]))
        when 'publishers' then exists (
          select 1
            from public.publisher_applications pa
           where pa.user_id = b.user_id
             and pa.status = 'approved'
        )
        else true
      end
    )
      and (
        nullif(btrim(coalesce(p_filters ->> 'country_code', '')), '') is null
        or b.country_code = lower(btrim(p_filters ->> 'country_code'))
      )
      and (
        nullif(btrim(coalesce(p_filters ->> 'language', '')), '') is null
        or b.language = lower(btrim(p_filters ->> 'language'))
      )
      and (
        nullif(btrim(coalesce(p_filters ->> 'gender', '')), '') is null
        or b.gender = lower(btrim(p_filters ->> 'gender'))
      )
      and (
        jsonb_typeof(p_filters -> 'genders') is distinct from 'array'
        or jsonb_array_length(p_filters -> 'genders') = 0
        or b.gender in (
          select lower(btrim(g.value))
          from jsonb_array_elements_text(p_filters -> 'genders') as g(value)
        )
      )
      and (
        coalesce((p_filters ->> 'active_days')::integer, 0) <= 0
        or (b.last_seen_at is not null
            and b.last_seen_at > now() - make_interval(days => (p_filters ->> 'active_days')::integer))
      )
  )
  select
    w.user_id,
    w.status = 'active' and w.role = 'user' and not w.is_admin and not w.is_blocked,
    case
      when w.status <> 'active' then 'inactive_account'
      when w.role <> 'user' then 'admin_role'
      when w.is_admin then 'admin_member'
      when w.is_blocked then 'blocked'
    end,
    w.last_seen_at
  from wanted w;
$function$
;

-- 3) official_deliver: ekli teslimat (5 argümanlı eski çağrılar varsayılanla sürer)
drop function if exists public.official_deliver(uuid, text, text, text, uuid);
CREATE OR REPLACE FUNCTION public.official_deliver(
  p_target uuid,
  p_kind text,
  p_body text,
  p_template text DEFAULT NULL::text,
  p_sent_by uuid DEFAULT NULL::uuid,
  p_attachments jsonb DEFAULT '[]'::jsonb
)
RETURNS TABLE(delivered_message_id uuid, delivered_conversation_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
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
    conversation_id, sender_id, client_id, body, kind, created_at
  )
  values (
    v_conv, v_official, gen_random_uuid(), v_body, v_kind, now()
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
revoke all on function public.official_deliver(uuid, text, text, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.official_deliver(uuid, text, text, text, uuid, jsonb) to service_role;

-- 4) Kampanya yürütme: kampanya eklerini teslimata geçir
CREATE OR REPLACE FUNCTION public.admin_official_broadcast_run(p_broadcast_id uuid, p_batch integer DEFAULT 40)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_campaign public.official_broadcasts%rowtype;
  v_target record;
  v_delivered record;
  v_batch integer := least(greatest(coalesce(p_batch, 40), 1), 100);
  v_sent integer := 0;
  v_skipped integer := 0;
  v_failed integer := 0;
  v_pending integer := 0;
begin
  perform public.admin_require('official_messages.send');

  if p_broadcast_id is null then
    raise exception 'broadcast_not_found' using errcode = 'P0002';
  end if;

  select * into v_campaign
  from public.official_broadcasts b
  where b.id = p_broadcast_id
  for update;

  if not found then
    raise exception 'broadcast_not_found' using errcode = 'P0002';
  end if;

  if v_campaign.status in ('cancelled', 'done') then
    return jsonb_build_object(
      'broadcast_id', p_broadcast_id,
      'status', v_campaign.status,
      'processed', 0,
      'sent', v_campaign.sent,
      'skipped', v_campaign.skipped,
      'failed', v_campaign.failed,
      'pending', 0
    );
  end if;

  update public.official_broadcasts b
     set status = 'running', started_at = coalesce(b.started_at, now())
   where b.id = p_broadcast_id;

  for v_target in
    select r.user_id
    from public.official_broadcast_recipients r
    where r.broadcast_id = p_broadcast_id
      and r.status = 'pending'
    order by r.user_id
    limit v_batch
    for update of r skip locked
  loop
    begin
      select * into v_delivered
      from public.official_deliver(
        v_target.user_id,
        'manual',
        v_campaign.body,
        'broadcast',
        v_uid,
        v_campaign.attachments
      );

      if v_delivered.delivered_message_id is null then
        update public.official_broadcast_recipients r
           set status = 'skipped',
               reason = coalesce(r.reason, 'not_delivered'),
               sent_at = now()
         where r.broadcast_id = p_broadcast_id and r.user_id = v_target.user_id;
        v_skipped := v_skipped + 1;
      else
        update public.official_broadcast_recipients r
           set status = 'sent',
               message_id = v_delivered.delivered_message_id,
               conversation_id = v_delivered.delivered_conversation_id,
               reason = null,
               sent_at = now()
         where r.broadcast_id = p_broadcast_id and r.user_id = v_target.user_id;
        v_sent := v_sent + 1;
      end if;
    exception when others then
      update public.official_broadcast_recipients r
         set status = 'failed',
             reason = left(sqlerrm, 120),
             sent_at = now()
       where r.broadcast_id = p_broadcast_id and r.user_id = v_target.user_id;
      v_failed := v_failed + 1;
    end;
  end loop;

  update public.official_broadcasts b
     set sent = b.sent + v_sent,
         skipped = b.skipped + v_skipped,
         failed = b.failed + v_failed
   where b.id = p_broadcast_id;

  select count(*)::integer into v_pending
  from public.official_broadcast_recipients r
  where r.broadcast_id = p_broadcast_id and r.status = 'pending';

  if v_pending = 0 then
    update public.official_broadcasts b
       set status = 'done', finished_at = now()
     where b.id = p_broadcast_id;

    perform public.admin_log(
      'official_message.broadcast_done',
      'official_broadcast',
      p_broadcast_id::text,
      null,
      jsonb_build_object(
        'sent', v_campaign.sent + v_sent,
        'skipped', v_campaign.skipped + v_skipped,
        'failed', v_campaign.failed + v_failed
      ),
      'Resmî Sigo toplu mesaj kampanyası tamamlandı'
    );
  end if;

  return jsonb_build_object(
    'broadcast_id', p_broadcast_id,
    'status', case when v_pending = 0 then 'done' else 'running' end,
    'processed', v_sent + v_skipped + v_failed,
    'batch_sent', v_sent,
    'batch_skipped', v_skipped,
    'batch_failed', v_failed,
    'sent', v_campaign.sent + v_sent,
    'skipped', v_campaign.skipped + v_skipped,
    'failed', v_campaign.failed + v_failed,
    'pending', v_pending
  );
end;
$function$
;

-- 5) Yeni kampanya: metin + resim/video + cinsiyet filtresi
CREATE OR REPLACE FUNCTION public.admin_official_broadcast_create_media(
  p_body text DEFAULT NULL::text,
  p_attachments jsonb DEFAULT '[]'::jsonb,
  p_audience text DEFAULT 'all'::text,
  p_user_ids uuid[] DEFAULT NULL::uuid[],
  p_filters jsonb DEFAULT '{}'::jsonb,
  p_label text DEFAULT NULL::text,
  p_max integer DEFAULT NULL::integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_atts jsonb := coalesce(p_attachments, '[]'::jsonb);
  v_atts_count integer := 0;
  v_audience text := lower(coalesce(nullif(btrim(p_audience), ''), 'all'));
  v_filters jsonb := coalesce(nullif(p_filters, '{}'::jsonb), '{}'::jsonb);
  v_id uuid;
  v_total integer := 0;
  v_pending integer := 0;
  v_skipped integer := 0;
begin
  perform public.admin_require('official_messages.send');

  if jsonb_typeof(v_atts) <> 'array' then
    raise exception 'invalid_attachments' using errcode = '22023';
  end if;

  v_atts_count := jsonb_array_length(v_atts);

  if v_atts_count > 20 then
    raise exception 'invalid_attachments' using errcode = '22023';
  end if;

  if v_atts_count > 0 and exists (
    select 1
    from jsonb_array_elements(v_atts) as item
    where jsonb_typeof(item) is distinct from 'object'
      or coalesce(item ->> 'kind', '') not in ('image', 'video')
      or coalesce(item ->> 'url', '') not like 'https://%'
      or char_length(coalesce(item ->> 'url', '')) > 1000
      or (nullif(item ->> 'size_bytes', '') is not null
          and (item ->> 'size_bytes') !~ '^[0-9]{1,15}$')
      or (nullif(item ->> 'duration_ms', '') is not null
          and (item ->> 'duration_ms') !~ '^[0-9]{1,9}$')
      or (nullif(item ->> 'width', '') is not null
          and (item ->> 'width') !~ '^[0-9]{1,5}$')
      or (nullif(item ->> 'height', '') is not null
          and (item ->> 'height') !~ '^[0-9]{1,5}$')
  ) then
    raise exception 'invalid_attachments' using errcode = '22023';
  end if;

  if v_atts_count > 0 then
    select coalesce(jsonb_agg(jsonb_build_object(
             'kind', item ->> 'kind',
             'url', item ->> 'url',
             'storage_key', nullif(item ->> 'storage_key', ''),
             'file_name', nullif(item ->> 'file_name', ''),
             'content_type', nullif(item ->> 'content_type', ''),
             'size_bytes', nullif(item ->> 'size_bytes', '')::bigint,
             'duration_ms', nullif(item ->> 'duration_ms', '')::integer,
             'width', nullif(item ->> 'width', '')::integer,
             'height', nullif(item ->> 'height', '')::integer
           ) order by ord), '[]'::jsonb)
      into v_atts
      from jsonb_array_elements(v_atts) with ordinality as entries(item, ord);
  end if;

  if v_body is null and v_atts_count = 0 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  if v_body is not null and char_length(v_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  if v_audience not in ('all', 'segment', 'selected', 'publishers') then
    raise exception 'invalid_audience' using errcode = '22023';
  end if;

  if v_audience = 'selected' and coalesce(array_length(p_user_ids, 1), 0) = 0 then
    raise exception 'invalid_recipients' using errcode = '22023';
  end if;

  insert into public.official_broadcasts (
    label, body, audience, filters, attachments, status, created_by
  )
  values (
    nullif(btrim(coalesce(p_label, '')), ''),
    v_body,
    v_audience,
    v_filters,
    v_atts,
    'draft',
    v_uid
  )
  returning id into v_id;

  with ranked as (
    select
      a.user_id,
      a.eligible,
      a.reason,
      row_number() over (
        partition by a.eligible
        order by a.last_seen_at desc nulls last, a.user_id
      ) as rn
    from public.official_broadcast_audience(v_audience, p_user_ids, v_filters) a
  ),
  picked as (
    select
      r.user_id,
      r.eligible and (coalesce(p_max, 0) <= 0 or r.rn <= p_max) as send,
      case
        when not r.eligible then r.reason
        when coalesce(p_max, 0) > 0 and r.rn > p_max then 'over_cap'
      end as why
    from ranked r
  ),
  written as (
    insert into public.official_broadcast_recipients (broadcast_id, user_id, status, reason)
    select v_id,
           p.user_id,
           case when p.send then 'pending' else 'skipped' end,
           case when p.send then null else p.why end
    from picked p
    on conflict (broadcast_id, user_id) do nothing
    returning 1
  )
  select count(*)::integer into v_total from written;

  select count(*)::integer into v_pending
  from public.official_broadcast_recipients r
  where r.broadcast_id = v_id and r.status = 'pending';

  select count(*)::integer into v_skipped
  from public.official_broadcast_recipients r
  where r.broadcast_id = v_id and r.status = 'skipped';

  update public.official_broadcasts b
     set total = v_total, skipped = v_skipped
   where b.id = v_id;

  if v_pending = 0 then
    raise exception 'no_sendable_targets' using errcode = '20001';
  end if;

  perform public.admin_log(
    'official_message.broadcast_create',
    'official_broadcast',
    v_id::text,
    null,
    jsonb_build_object(
      'audience', v_audience,
      'filters', v_filters,
      'total', v_total,
      'pending', v_pending,
      'skipped', v_skipped,
      'label', p_label,
      'attachments', v_atts_count,
      'body_preview', left(coalesce(v_body, '[media]'), 160)
    ),
    'Resmî Sigo hesabından toplu mesaj kampanyası oluşturuldu'
  );

  return jsonb_build_object(
    'broadcast_id', v_id,
    'total', v_total,
    'pending', v_pending,
    'skipped', v_skipped
  );
end;
$function$;
revoke all on function public.admin_official_broadcast_create_media(text, jsonb, text, uuid[], jsonb, text, integer) from public, anon;
grant execute on function public.admin_official_broadcast_create_media(text, jsonb, text, uuid[], jsonb, text, integer) to authenticated, service_role;

-- 6) Kampanya listesi: ekleri de döndür
drop function if exists public.admin_official_broadcasts(integer);
CREATE OR REPLACE FUNCTION public.admin_official_broadcasts(p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, label text, body text, audience text, filters jsonb, status text, total integer, sent integer, skipped integer, failed integer, created_by uuid, creator_username text, created_at timestamp with time zone, started_at timestamp with time zone, finished_at timestamp with time zone, pending integer, attachments jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  perform public.admin_require('official_messages.view');

  return query
  select
    b.id,
    b.label,
    b.body,
    b.audience,
    b.filters,
    b.status,
    b.total,
    b.sent,
    b.skipped,
    b.failed,
    b.created_by,
    c.username,
    b.created_at,
    b.started_at,
    b.finished_at,
    (
      select count(*)::integer
      from public.official_broadcast_recipients r
      where r.broadcast_id = b.id and r.status = 'pending'
    ),
    b.attachments
  from public.official_broadcasts b
  left join public.profiles c on c.id = b.created_by
  order by b.created_at desc, b.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
end;
$function$
;
revoke all on function public.admin_official_broadcasts(integer) from public, anon;
grant execute on function public.admin_official_broadcasts(integer) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270320000000', 'official_broadcast_media_gender')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
commit;
