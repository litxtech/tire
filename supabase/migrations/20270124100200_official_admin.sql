-- ---------------------------------------------------------------------------
-- Yönetici paneli: resmî Sigo hesabı görünümü ve manuel mesaj gönderimi.
--
-- İzinler:
--   official_messages.view : hesabı, karşılama şablonlarını ve gönderim
--                            geçmişini görme, alıcı arama
--   official_messages.send : resmî hesap adına mesaj gönderme
--
-- admin ve super_admin gönderim yapabilir; support yalnızca görüntüler.
-- Gönderim yapıldığında `official_messages.send` iznine sahip diğer
-- yöneticilere bildirim merkezi satırı ve (cihazı varsa) push kuyruğu
-- yazılır; gönderen yönetici kendine bildirim almaz. Tüm gönderimler
-- admin_audit_log'a işlenir.
-- ---------------------------------------------------------------------------

begin;

insert into public.admin_permissions_catalog (permission, description)
values
  ('official_messages.view', 'Resmî Sigo hesabı, şablonlar ve gönderim geçmişi'),
  ('official_messages.send', 'Resmî Sigo hesabı adına mesaj gönderme')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('admin', 'official_messages.view'),
  ('admin', 'official_messages.send'),
  ('support', 'official_messages.view')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Panel özeti: profil, istatistikler, şablonlar ve son gönderimler.
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_account()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_account jsonb;
  v_templates jsonb;
  v_recent jsonb;
  v_welcome integer := 0;
  v_manual integer := 0;
  v_today integer := 0;
begin
  perform public.admin_require('official_messages.view');

  select jsonb_build_object(
           'kind', oa.kind,
           'user_id', oa.user_id,
           'display_name', oa.display_name,
           'username', p.username,
           'first_name', p.first_name,
           'last_name', p.last_name,
           'bio', p.bio,
           'avatar_url', p.avatar_url,
           'country_code', p.country_code,
           'discoverable', p.discoverable,
           'language', pp.language,
           'status', pp.status,
           'created_at', p.created_at
         )
    into v_account
    from public.official_accounts oa
    left join public.profiles p on p.id = oa.user_id
    left join public.profiles_private pp on pp.user_id = oa.user_id
   where oa.kind = 'sigo';

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'locale', t.locale,
               'title', t.title,
               'body', t.body
             )
             order by t.locale
           ),
           '[]'::jsonb
         )
    into v_templates
    from public.official_welcome_templates t;

  select count(*) filter (where l.kind = 'welcome'),
         count(*) filter (where l.kind = 'manual'),
         count(*) filter (where l.created_at >= current_date)
    into v_welcome, v_manual, v_today
    from public.official_message_log l;

  select coalesce(
           jsonb_agg(s.row_json order by s.created_at desc),
           '[]'::jsonb
         )
    into v_recent
    from (
      select l.created_at,
             jsonb_build_object(
               'log_id', l.id,
               'target_user_id', l.target_user_id,
               'username', p.username,
               'first_name', p.first_name,
               'last_name', p.last_name,
               'avatar_url', p.avatar_url,
               'kind', l.kind,
               'template', l.template,
               'body_preview', left(coalesce(m.body, ''), 160),
               'sent_at', l.created_at
             ) as row_json
        from public.official_message_log l
        left join public.profiles p on p.id = l.target_user_id
        left join public.messages m on m.id = l.message_id
       order by l.created_at desc
       limit 25
    ) s;

  return jsonb_build_object(
    'account', v_account,
    'stats', jsonb_build_object(
      'welcome_sent', v_welcome,
      'manual_sent', v_manual,
      'sent_today', v_today,
      'template_count', jsonb_array_length(v_templates)
    ),
    'templates', v_templates,
    'recent', v_recent
  );
end;
$$;

revoke all on function public.admin_official_account() from public;
grant execute on function public.admin_official_account() to authenticated;

-- ---------------------------------------------------------------------------
-- Alıcı arama. En az 2 karakter; kullanıcı adı, ad veya soyad eşleşir.
-- Resmî hesap sonuçlardan çıkarılır. Sonuçlar durum bilgisiyle döner;
-- pasif hesaplara gönderim arayüzde engellenir, sunucu da reddeder.
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_targets(
  p_search text,
  p_limit integer default 10
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_q text := lower(btrim(coalesce(p_search, '')));
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 20);
  v_official uuid := public.official_account_user('sigo');
  v_rows jsonb;
begin
  perform public.admin_require('official_messages.view');

  v_q := regexp_replace(v_q, '^@', '');
  if char_length(v_q) < 2 then
    return '[]'::jsonb;
  end if;

  select coalesce(
           jsonb_agg(s.row_json order by s.rank, s.username_lower),
           '[]'::jsonb
         )
    into v_rows
    from (
      select p.username_lower,
             case
               when p.username_lower = v_q then 0
               when p.username_lower like v_q || '%' then 1
               when lower(coalesce(p.first_name, '')) like v_q || '%' then 2
               when lower(coalesce(p.last_name, '')) like v_q || '%' then 3
               else 4
             end as rank,
             jsonb_build_object(
               'user_id', p.id,
               'username', p.username,
               'first_name', p.first_name,
               'last_name', p.last_name,
               'avatar_url', p.avatar_url,
               'country_code', p.country_code,
               'status', pp.status,
               'language', pp.language,
               'last_welcome_at', w.last_welcome_at,
               'last_manual_at', m.last_manual_at
             ) as row_json
        from public.profiles p
        join public.profiles_private pp on pp.user_id = p.id
        left join lateral (
          select max(l.created_at) as last_welcome_at
            from public.official_message_log l
           where l.target_user_id = p.id
             and l.kind = 'welcome'
        ) w on true
        left join lateral (
          select max(l.created_at) as last_manual_at
            from public.official_message_log l
           where l.target_user_id = p.id
             and l.kind = 'manual'
        ) m on true
       where (v_official is null or p.id <> v_official)
         and (
           p.username_lower like '%' || v_q || '%'
           or lower(coalesce(p.first_name, '')) like '%' || v_q || '%'
           or lower(coalesce(p.last_name, '')) like '%' || v_q || '%'
         )
       order by rank, p.username_lower
       limit v_limit
    ) s;

  return v_rows;
end;
$$;

revoke all on function public.admin_official_targets(text, integer) from public;
grant execute on function public.admin_official_targets(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Resmî hesap adına manuel mesaj.
--
-- Gövde 1..4000 karakter; hedef etkin olmalı; iki yönde engel olmamalı.
-- Mesaj normal sohbet akışına yazılır (mevcut karşılama sohbeti varsa
-- yeniden kullanılır). Gönderimden sonra diğer yetkili yöneticiler
-- bilgilendirilir.
-- ---------------------------------------------------------------------------
create or replace function public.admin_send_official_message(
  p_target_user_id uuid,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_official uuid := public.official_account_user('sigo');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_status public.account_status;
  v_username text;
  v_delivered record;
  v_admin record;
  v_sender text;
  v_title text;
  v_body_push text;
  v_link text;
begin
  perform public.admin_require('official_messages.send');

  if p_target_user_id is null or v_official is null then
    raise exception 'invalid_target' using errcode = '22023';
  end if;

  if p_target_user_id = v_official then
    raise exception 'invalid_target' using errcode = '22023';
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  select p.username, pp.status
    into v_username, v_status
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
   where p.id = p_target_user_id;

  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  if v_status <> 'active' then
    raise exception 'account_not_active' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = p_target_user_id and b.blocked_id = v_official)
       or (b.blocker_id = v_official and b.blocked_id = p_target_user_id)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  select *
    into v_delivered
    from public.official_deliver(
      p_target_user_id, 'manual', v_body, 'manual', v_uid
    );

  if v_delivered.delivered_message_id is null then
    raise exception 'message_not_delivered' using errcode = 'P0001';
  end if;

  select pr.username into v_sender
  from public.profiles pr
  where pr.id = v_uid;

  -- Gönderimi yapan dışındaki yetkili yöneticilere bilgi.
  for v_admin in
    select am.user_id, pp.language
      from public.admin_members am
      join public.profiles_private pp on pp.user_id = am.user_id
     where am.active
       and pp.status = 'active'
       and am.user_id <> v_uid
       and (
         am.role = 'super_admin'
         or exists (
           select 1 from public.admin_role_permissions rp
            where rp.role = am.role
              and rp.permission = 'official_messages.send'
         )
         or exists (
           select 1 from public.admin_member_permissions mp
            where mp.user_id = am.user_id
              and mp.permission = 'official_messages.send'
         )
       )
     order by am.user_id
  loop
    if v_admin.language = 'tr' then
      v_title := 'Sigo hesabından mesaj gönderildi';
      v_body_push := '@' || coalesce(v_sender, 'admin')
        || ' → @' || coalesce(v_username, 'kullanıcı')
        || ': ' || left(v_body, 100);
    else
      v_title := 'Message sent from the Sigo account';
      v_body_push := '@' || coalesce(v_sender, 'admin')
        || ' → @' || coalesce(v_username, 'user')
        || ': ' || left(v_body, 100);
    end if;

    v_link := '/admin/users/' || p_target_user_id::text;

    insert into public.notifications (
      user_id, kind, entity_type, entity_id, data
    )
    values (
      v_admin.user_id,
      'system',
      'official_message',
      v_delivered.delivered_message_id,
      jsonb_build_object(
        'source', 'official_message',
        'title', v_title,
        'body', v_body_push,
        'deep_link', v_link,
        'target_user_id', p_target_user_id::text,
        'message_id', v_delivered.delivered_message_id::text,
        'sent_by', v_uid::text
      )
    );

    if exists (
      select 1 from public.push_devices d
       where d.user_id = v_admin.user_id and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_admin.user_id,
        'official_message',
        'official_message:' || v_delivered.delivered_message_id::text
          || ':' || v_admin.user_id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body_push,
          'data', jsonb_build_object(
            'deep_link', v_link,
            'type', 'official_message',
            'target_user_id', p_target_user_id::text,
            'message_id', v_delivered.delivered_message_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;

  perform public.admin_log(
    'official_message.send',
    'official_message',
    v_delivered.delivered_message_id::text,
    null,
    jsonb_build_object(
      'target_user_id', p_target_user_id::text,
      'target_username', v_username,
      'conversation_id', v_delivered.delivered_conversation_id::text,
      'body_preview', left(v_body, 160)
    ),
    'Resmî Sigo hesabından manuel mesaj'
  );

  return jsonb_build_object(
    'message_id', v_delivered.delivered_message_id,
    'conversation_id', v_delivered.delivered_conversation_id,
    'target_user_id', p_target_user_id,
    'target_username', v_username
  );
end;
$$;

revoke all on function public.admin_send_official_message(uuid, text) from public;
grant execute on function public.admin_send_official_message(uuid, text) to authenticated;

commit;
