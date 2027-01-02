-- 2027-06-15 — Tam ekran açılır duyuru kartları (yönetici kontrollü).
-- Yönetici metin, resim, video veya YouTube bağlantısı ve isteğe bağlı bir
-- bağlantı düğmesiyle çok adımlı kartlar hazırlar; mobil yönetim panelinde
-- kullanıcının göreceği tam ekran önizlemeyi canlı görür. Yayınlanan duyuru
-- uygulamaya giren kullanıcıya komisyon tanıtım kartlarıyla aynı tasarımda
-- bir kez tam ekran gösterilir.
--
-- Takılı kalmama güvencesi: kullanıcı kartı hangi adımda kapatırsa kapatsın
-- (X, donanım geri tuşu, son karttaki "Anladım" veya bağlantı düğmesi)
-- `popup_announcement_dismissals` tablosuna (duyuru + kullanıcı + sürüm)
-- kaydı yazılır. Aynı sürüm bir daha gösterilmez. Yönetici içeriği güncelleyip
-- yeniden yayınladığında sürüm artar ve duyuru bir kez daha görünür.
--
-- Mevcut sistemlerden ayrıdır: web duyuruları, kampanya bannerları, özellik
-- tanıtımları ve karakter bildirimleri tablolarına/RPC'lerine dokunmaz.
-- Tablolarda RLS açık; public/anon/authenticated için doğrudan yetki yoktur.
-- Okuma/yazma yalnızca aşağıdaki RPC'lerden yapılır ve admin işlemleri
-- admin_require + admin_log denetiminden geçer.

-- ---------------------------------------------------------------------------
-- Tablolar
-- ---------------------------------------------------------------------------

create table if not exists public.popup_announcements (
  id uuid primary key default gen_random_uuid(),
  eyebrow text not null check (char_length(btrim(eyebrow)) between 1 and 80),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'hidden')),
  revision integer not null default 0 check (revision >= 0),
  priority integer not null default 0 check (priority between -1000 and 1000),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null
);

create table if not exists public.popup_announcement_cards (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null
    references public.popup_announcements (id) on delete cascade,
  position smallint not null check (position between 0 and 11),
  accent text not null default 'pink'
    check (accent in ('pink', 'violet', 'mint', 'gold', 'cyan')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text check (body is null or char_length(btrim(body)) <= 2000),
  media_kind text not null default 'none'
    check (media_kind in ('none', 'image', 'video', 'youtube')),
  media_url text check (
    media_url is null
    or (char_length(media_url) <= 1000 and media_url ~ '^https://')
  ),
  youtube_id text check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  link_label text check (
    link_label is null or char_length(btrim(link_label)) between 1 and 60
  ),
  link_url text check (link_url is null or char_length(btrim(link_url)) between 2 and 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint popup_announcement_cards_media_consistent check (
    (media_kind = 'none' and media_url is null and youtube_id is null)
    or (media_kind in ('image', 'video') and media_url is not null and youtube_id is null)
    or (media_kind = 'youtube' and youtube_id is not null and media_url is null)
  ),
  constraint popup_announcement_cards_link_consistent check (
    (link_label is null and link_url is null)
    or (link_label is not null and link_url is not null)
  ),
  constraint popup_announcement_cards_position_unique unique (announcement_id, position)
);

create table if not exists public.popup_announcement_dismissals (
  announcement_id uuid not null
    references public.popup_announcements (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  revision integer not null check (revision >= 0),
  dismissed_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);

alter table public.popup_announcements enable row level security;
alter table public.popup_announcement_cards enable row level security;
alter table public.popup_announcement_dismissals enable row level security;

revoke all on public.popup_announcements from public, anon, authenticated;
revoke all on public.popup_announcement_cards from public, anon, authenticated;
revoke all on public.popup_announcement_dismissals from public, anon, authenticated;

create index if not exists popup_announcements_status_idx
  on public.popup_announcements (status, priority desc, published_at desc);
create index if not exists popup_announcement_cards_announcement_idx
  on public.popup_announcement_cards (announcement_id, position);
create index if not exists popup_announcement_dismissals_user_idx
  on public.popup_announcement_dismissals (user_id);

-- ---------------------------------------------------------------------------
-- Uygulama okuma RPC'si (yalnızca kullanıcının henüz kapatmadığı yayındakiler)
-- ---------------------------------------------------------------------------

create or replace function public.get_my_popup_announcements()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'eyebrow', a.eyebrow,
        'revision', a.revision,
        'priority', a.priority,
        'published_at', a.published_at,
        'cards', (
          select coalesce(
            jsonb_agg(
              jsonb_build_object(
                'accent', c.accent,
                'title', c.title,
                'body', c.body,
                'media_kind', c.media_kind,
                'media_url', c.media_url,
                'youtube_id', c.youtube_id,
                'link_label', c.link_label,
                'link_url', c.link_url
              )
              order by c.position asc
            ),
            '[]'::jsonb
          )
          from public.popup_announcement_cards c
          where c.announcement_id = a.id
        )
      )
      order by a.priority desc, a.published_at desc nulls last, a.created_at desc
    ),
    '[]'::jsonb
  )
  from (
    select pa.*
    from public.popup_announcements pa
    where pa.status = 'published'
      and (select auth.uid()) is not null
      and not exists (
        select 1
        from public.popup_announcement_dismissals d
        where d.announcement_id = pa.id
          and d.user_id = (select auth.uid())
          and d.revision >= pa.revision
      )
    order by pa.priority desc, pa.published_at desc nulls last, pa.created_at desc
    limit 5
  ) a;
$$;

revoke all on function public.get_my_popup_announcements() from public, anon;
grant execute on function public.get_my_popup_announcements() to authenticated;

-- ---------------------------------------------------------------------------
-- Kullanıcı kapatma RPC'si: kart hangi yolla kapanırsa kapansın bir daha açılmaz
-- ---------------------------------------------------------------------------

create or replace function public.dismiss_popup_announcement(p_announcement_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rev integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select a.revision
    into v_rev
    from public.popup_announcements a
   where a.id = p_announcement_id
     and a.status = 'published';

  -- Duyuru silinmiş/gizlenmişse kullanıcı tarafında işlem zaten tamamdır.
  if not found then
    return jsonb_build_object('ok', false);
  end if;

  insert into public.popup_announcement_dismissals (
    announcement_id, user_id, revision, dismissed_at
  )
  values (p_announcement_id, v_uid, v_rev, now())
  on conflict (announcement_id, user_id) do update
    set revision = greatest(
      public.popup_announcement_dismissals.revision,
      excluded.revision
    ),
    dismissed_at = now();

  return jsonb_build_object('ok', true, 'revision', v_rev);
end;
$$;

revoke all on function public.dismiss_popup_announcement(uuid) from public, anon;
grant execute on function public.dismiss_popup_announcement(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin okuma
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_popup_announcements()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_items jsonb;
begin
  perform public.admin_require('announcements.view');
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'eyebrow', a.eyebrow,
        'status', a.status,
        'revision', a.revision,
        'priority', a.priority,
        'published_at', a.published_at,
        'created_at', a.created_at,
        'updated_at', a.updated_at,
        'dismissed_count', (
          select count(*)::integer
          from public.popup_announcement_dismissals d
          where d.announcement_id = a.id
            and d.revision >= a.revision
        ),
        'cards', (
          select coalesce(
            jsonb_agg(
              jsonb_build_object(
                'accent', c.accent,
                'title', c.title,
                'body', c.body,
                'media_kind', c.media_kind,
                'media_url', c.media_url,
                'youtube_id', c.youtube_id,
                'link_label', c.link_label,
                'link_url', c.link_url
              )
              order by c.position asc
            ),
            '[]'::jsonb
          )
          from public.popup_announcement_cards c
          where c.announcement_id = a.id
        )
      )
      order by a.updated_at desc, a.created_at desc, a.id desc
    ),
    '[]'::jsonb
  )
  into v_items
  from public.popup_announcements a;

  return jsonb_build_object('items', v_items);
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin kaydetme (oluştur/güncelle)
-- ---------------------------------------------------------------------------

create or replace function public.admin_save_popup_announcement(
  p_id uuid,
  p_eyebrow text,
  p_cards jsonb,
  p_status text,
  p_priority integer default 0,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_eyebrow text := btrim(coalesce(p_eyebrow, ''));
  v_status text := lower(btrim(coalesce(p_status, 'draft')));
  v_priority integer := coalesce(p_priority, 0);
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_uid uuid := (select auth.uid());
  v_row public.popup_announcements%rowtype;
  v_before jsonb;
  v_old_cards jsonb;
  v_cards jsonb := '[]'::jsonb;
  v_card jsonb;
  v_accent text;
  v_title text;
  v_body text;
  v_kind text;
  v_media_url text;
  v_youtube text;
  v_link_label text;
  v_link_url text;
  v_rev integer;
  v_published_at timestamptz;
  v_i integer;
begin
  perform public.admin_require('announcements.manage');

  if char_length(v_eyebrow) < 1 or char_length(v_eyebrow) > 80 then
    raise exception 'invalid_announcement_eyebrow' using errcode = '22023';
  end if;
  if v_status not in ('draft', 'published', 'hidden') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if v_priority < -1000 or v_priority > 1000 then
    raise exception 'invalid_priority' using errcode = '22023';
  end if;
  if p_cards is null or jsonb_typeof(p_cards) <> 'array' then
    raise exception 'invalid_cards' using errcode = '22023';
  end if;
  if jsonb_array_length(p_cards) < 1 or jsonb_array_length(p_cards) > 12 then
    raise exception 'invalid_cards' using errcode = '22023';
  end if;

  for v_card in select value from jsonb_array_elements(p_cards) loop
    if jsonb_typeof(v_card) <> 'object' then
      raise exception 'invalid_cards' using errcode = '22023';
    end if;

    v_accent := lower(btrim(coalesce(v_card ->> 'accent', 'pink')));
    v_title := btrim(coalesce(v_card ->> 'title', ''));
    v_body := nullif(btrim(coalesce(v_card ->> 'body', '')), '');
    v_kind := lower(btrim(coalesce(v_card ->> 'media_kind', 'none')));
    v_media_url := nullif(btrim(coalesce(v_card ->> 'media_url', '')), '');
    v_youtube := nullif(btrim(coalesce(v_card ->> 'youtube_id', '')), '');
    v_link_label := nullif(btrim(coalesce(v_card ->> 'link_label', '')), '');
    v_link_url := nullif(btrim(coalesce(v_card ->> 'link_url', '')), '');

    if v_accent not in ('pink', 'violet', 'mint', 'gold', 'cyan') then
      raise exception 'invalid_card_accent' using errcode = '22023';
    end if;
    if char_length(v_title) < 1 or char_length(v_title) > 120 then
      raise exception 'invalid_card_title' using errcode = '22023';
    end if;
    if v_body is not null and char_length(v_body) > 2000 then
      raise exception 'invalid_card_body' using errcode = '22023';
    end if;
    if v_kind not in ('none', 'image', 'video', 'youtube') then
      raise exception 'invalid_card_media' using errcode = '22023';
    end if;

    if v_kind = 'youtube' then
      if v_youtube is null and v_media_url is not null then
        v_youtube := substring(
          v_media_url from '(?:youtu\.be/|v=|embed/|shorts/|live/)([A-Za-z0-9_-]{11})'
        );
      end if;
      if v_youtube is null or v_youtube !~ '^[A-Za-z0-9_-]{11}$' then
        raise exception 'invalid_card_media' using errcode = '22023';
      end if;
      v_media_url := null;
    elsif v_kind in ('image', 'video') then
      if v_media_url is null
         or v_media_url !~ '^https://'
         or char_length(v_media_url) > 1000 then
        raise exception 'invalid_card_media' using errcode = '22023';
      end if;
      v_youtube := null;
    else
      v_media_url := null;
      v_youtube := null;
    end if;

    if v_link_label is null and v_link_url is null then
      null;
    elsif v_link_label is null or v_link_url is null then
      raise exception 'invalid_card_link' using errcode = '22023';
    else
      if char_length(v_link_label) < 1 or char_length(v_link_label) > 60 then
        raise exception 'invalid_card_link' using errcode = '22023';
      end if;
      if char_length(v_link_url) < 2 or char_length(v_link_url) > 400 then
        raise exception 'invalid_card_link' using errcode = '22023';
      end if;
      if not (
        v_link_url ~ '^https://'
        or (
          left(v_link_url, 1) = '/'
          and left(v_link_url, 2) <> '//'
          and v_link_url !~ '\s'
          and position('[' in v_link_url) = 0
        )
      ) then
        raise exception 'invalid_card_link' using errcode = '22023';
      end if;
    end if;

    v_cards := v_cards || jsonb_build_array(
      jsonb_build_object(
        'accent', v_accent,
        'title', v_title,
        'body', v_body,
        'media_kind', v_kind,
        'media_url', v_media_url,
        'youtube_id', v_youtube,
        'link_label', v_link_label,
        'link_url', v_link_url
      )
    );
  end loop;

  if p_id is null then
    v_rev := case when v_status = 'published' then 1 else 0 end;
    v_published_at := case when v_status = 'published' then now() else null end;

    insert into public.popup_announcements (
      eyebrow, status, revision, priority, published_at, created_by, updated_by
    )
    values (
      v_eyebrow, v_status, v_rev, v_priority, v_published_at, v_uid, v_uid
    )
    returning * into v_row;

    for v_i in 0 .. jsonb_array_length(v_cards) - 1 loop
      v_card := v_cards -> v_i;
      insert into public.popup_announcement_cards (
        announcement_id, position, accent, title, body,
        media_kind, media_url, youtube_id, link_label, link_url
      )
      values (
        v_row.id, v_i,
        v_card ->> 'accent',
        v_card ->> 'title',
        nullif(coalesce(v_card ->> 'body', ''), ''),
        v_card ->> 'media_kind',
        nullif(coalesce(v_card ->> 'media_url', ''), ''),
        nullif(coalesce(v_card ->> 'youtube_id', ''), ''),
        nullif(coalesce(v_card ->> 'link_label', ''), ''),
        nullif(coalesce(v_card ->> 'link_url', ''), '')
      );
    end loop;

    perform public.admin_log('popup_announcement.create', 'popup_announcements',
      v_row.id::text, null,
      jsonb_build_object(
        'eyebrow', v_row.eyebrow,
        'status', v_row.status,
        'revision', v_row.revision,
        'priority', v_row.priority,
        'cards', jsonb_array_length(v_cards)
      ), v_reason);
  else
    select * into v_row
      from public.popup_announcements pa
     where pa.id = p_id
     for update;
    if not found then
      raise exception 'announcement_not_found' using errcode = 'P0002';
    end if;

    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'accent', c.accent,
          'title', c.title,
          'body', c.body,
          'media_kind', c.media_kind,
          'media_url', c.media_url,
          'youtube_id', c.youtube_id,
          'link_label', c.link_label,
          'link_url', c.link_url
        )
        order by c.position asc
      ),
      '[]'::jsonb
    )
    into v_old_cards
    from public.popup_announcement_cards c
    where c.announcement_id = p_id;

    v_before := jsonb_build_object(
      'eyebrow', v_row.eyebrow,
      'status', v_row.status,
      'revision', v_row.revision,
      'priority', v_row.priority,
      'cards', jsonb_array_length(v_old_cards)
    );

    if v_status = 'published'
       and (v_row.status <> 'published' or v_row.eyebrow <> v_eyebrow or v_old_cards <> v_cards) then
      v_rev := v_row.revision + 1;
      v_published_at := now();
    else
      v_rev := v_row.revision;
      v_published_at := v_row.published_at;
    end if;

    update public.popup_announcements
       set eyebrow = v_eyebrow,
           status = v_status,
           revision = v_rev,
           priority = v_priority,
           published_at = v_published_at,
           updated_at = now(),
           updated_by = v_uid
     where id = p_id
     returning * into v_row;

    delete from public.popup_announcement_cards c where c.announcement_id = p_id;

    for v_i in 0 .. jsonb_array_length(v_cards) - 1 loop
      v_card := v_cards -> v_i;
      insert into public.popup_announcement_cards (
        announcement_id, position, accent, title, body,
        media_kind, media_url, youtube_id, link_label, link_url
      )
      values (
        p_id, v_i,
        v_card ->> 'accent',
        v_card ->> 'title',
        nullif(coalesce(v_card ->> 'body', ''), ''),
        v_card ->> 'media_kind',
        nullif(coalesce(v_card ->> 'media_url', ''), ''),
        nullif(coalesce(v_card ->> 'youtube_id', ''), ''),
        nullif(coalesce(v_card ->> 'link_label', ''), ''),
        nullif(coalesce(v_card ->> 'link_url', ''), '')
      );
    end loop;

    perform public.admin_log('popup_announcement.update', 'popup_announcements',
      v_row.id::text, v_before,
      jsonb_build_object(
        'eyebrow', v_row.eyebrow,
        'status', v_row.status,
        'revision', v_row.revision,
        'priority', v_row.priority,
        'cards', jsonb_array_length(v_cards)
      ), v_reason);
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'eyebrow', v_row.eyebrow,
    'status', v_row.status,
    'revision', v_row.revision,
    'priority', v_row.priority,
    'published_at', v_row.published_at,
    'updated_at', v_row.updated_at,
    'cards', v_cards
  );
end;
$$;

create or replace function public.admin_set_popup_announcement_status(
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
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_row public.popup_announcements%rowtype;
  v_rev integer;
  v_published_at timestamptz;
begin
  perform public.admin_require('announcements.manage');
  if v_status not in ('draft', 'published', 'hidden') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select * into v_row
    from public.popup_announcements pa
   where pa.id = p_id
   for update;
  if not found then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;
  if v_row.status = v_status then
    return jsonb_build_object(
      'id', v_row.id, 'status', v_row.status, 'revision', v_row.revision
    );
  end if;

  if v_status = 'published' and v_row.status <> 'published' then
    v_rev := v_row.revision + 1;
    v_published_at := now();
  else
    v_rev := v_row.revision;
    v_published_at := v_row.published_at;
  end if;

  update public.popup_announcements
     set status = v_status,
         revision = v_rev,
         published_at = v_published_at,
         updated_at = now(),
         updated_by = (select auth.uid())
   where id = p_id
   returning * into v_row;

  perform public.admin_log('popup_announcement.status', 'popup_announcements',
    v_row.id::text,
    jsonb_build_object('eyebrow', v_row.eyebrow, 'status', v_row.status),
    jsonb_build_object('eyebrow', v_row.eyebrow, 'status', v_status, 'revision', v_rev),
    v_reason);

  return jsonb_build_object(
    'id', v_row.id, 'status', v_row.status, 'revision', v_row.revision
  );
end;
$$;

create or replace function public.admin_delete_popup_announcement(
  p_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_row public.popup_announcements%rowtype;
begin
  perform public.admin_require('announcements.manage');
  select * into v_row
    from public.popup_announcements pa
   where pa.id = p_id;
  if not found then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;
  delete from public.popup_announcements pa where pa.id = p_id;
  perform public.admin_log('popup_announcement.delete', 'popup_announcements',
    p_id::text,
    jsonb_build_object(
      'eyebrow', v_row.eyebrow, 'status', v_row.status, 'revision', v_row.revision
    ), null, v_reason);
  return jsonb_build_object('id', p_id, 'deleted', true);
end;
$$;

revoke all on function public.admin_list_popup_announcements() from public, anon;
revoke all on function public.admin_save_popup_announcement(uuid, text, jsonb, text, integer, text) from public, anon;
revoke all on function public.admin_set_popup_announcement_status(uuid, text, text) from public, anon;
revoke all on function public.admin_delete_popup_announcement(uuid, text) from public, anon;

grant execute on function public.admin_list_popup_announcements() to authenticated;
grant execute on function public.admin_save_popup_announcement(uuid, text, jsonb, text, integer, text) to authenticated;
grant execute on function public.admin_set_popup_announcement_status(uuid, text, text) to authenticated;
grant execute on function public.admin_delete_popup_announcement(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description) values
  ('announcements.view', 'Uygulama içi tam ekran duyuruları listeleme ve önizleme'),
  ('announcements.manage', 'Uygulama içi tam ekran duyuru oluşturma, yayınlama ve kaldırma')
on conflict do nothing;

insert into public.admin_role_permissions (role, permission) values
  ('super_admin', 'announcements.view'),
  ('super_admin', 'announcements.manage'),
  ('admin', 'announcements.view'),
  ('admin', 'announcements.manage')
on conflict do nothing;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270615000100', 'popup_announcements')
on conflict (version) do update set name = excluded.name;

commit;
