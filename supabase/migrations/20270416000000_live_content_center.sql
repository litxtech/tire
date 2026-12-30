-- Canlı İçerik Merkezi (Cüzdan / Davet / Ajans)
-- Yönetim panelindeki tek merkez sayfasından, uygulama build'i almadan düzenlenebilen:
--   1) content_notes          → modül ekranlarının üstünde görünen notlar (çok dilli, tarih pencereli)
--   2) content_text_overrides → uygulama sözlüğündeki metinlerin canlı ezilmesi (dil bazlı)
--   3) Sayısal ayarlar mevcut RPC'lerle yönetilir:
--        Cüzdan: admin_update_payout_settings, admin_set_usd_per_coin
--        Davet : admin_update_referral_campaign
--        Ajans : admin_update_agency_settings, admin_set_live_goal_defaults
-- Okuma RPC'si: app_content_bundle (anon + authenticated).
-- Yazma/lista RPC'leri: admin_content_* (admin_require + admin_log).
begin;

create table if not exists public.content_notes (
  id uuid primary key default gen_random_uuid(),
  module text not null check (module in ('wallet', 'invite', 'agency')),
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  title jsonb not null default '{}'::jsonb check (jsonb_typeof(title) = 'object'),
  body jsonb not null default '{}'::jsonb check (jsonb_typeof(body) = 'object'),
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  sort_order integer not null default 0,
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint content_notes_window_chk check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create index if not exists content_notes_module_idx
  on public.content_notes (module, active, sort_order);

create table if not exists public.content_text_overrides (
  key text not null check (char_length(key) between 3 and 80),
  locale text not null check (locale ~ '^[a-z]{2,5}$'),
  module text not null check (module in ('wallet', 'invite', 'agency')),
  override_text text not null check (char_length(override_text) between 1 and 2000),
  active boolean not null default true,
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (key, locale)
);

create index if not exists content_text_overrides_locale_idx
  on public.content_text_overrides (locale, active);

alter table public.content_notes enable row level security;
alter table public.content_text_overrides enable row level security;

revoke all on table public.content_notes from anon, authenticated;
revoke all on table public.content_text_overrides from anon, authenticated;

comment on table public.content_notes is 'Canlı içerik merkezi: modül ekranlarında gösterilen notlar (jsonb başlık/gövde, dil kodlu).';
comment on table public.content_text_overrides is 'Canlı içerik merkezi: uygulama sözlüğü metinlerinin dil bazlı canlı ezilmesi.';

-- Anahtarın ait olduğu modül (uygulama sözlüğü öneklerine göre).
create or replace function public.content_text_module(p_key text)
returns text
language sql
immutable
as $fn$
  select case
    when p_key is null then null
    when starts_with(p_key, 'wallet.') or starts_with(p_key, 'earnings.') then 'wallet'
    when starts_with(p_key, 'referral.') or starts_with(p_key, 'shareApp.') then 'invite'
    when starts_with(p_key, 'agency.') or starts_with(p_key, 'agencyJoin.') or starts_with(p_key, 'agencyPage.') then 'agency'
    else null
  end
$fn$;

-- Çok dilli metin haritasından istenen dil için metin seçer:
-- istenen dil → en → tr → herhangi bir dolu değer → ''.
create or replace function public.content_pick_text(p_map jsonb, p_locale text)
returns text
language sql
stable
as $fn$
  select coalesce(
    nullif(btrim(coalesce(p_map ->> lower(coalesce(p_locale, '')), '')), ''),
    nullif(btrim(coalesce(p_map ->> 'en', '')), ''),
    nullif(btrim(coalesce(p_map ->> 'tr', '')), ''),
    (
      select nullif(btrim(e.value), '')
      from jsonb_each_text(
        case when jsonb_typeof(coalesce(p_map, '{}'::jsonb)) = 'object' then p_map else '{}'::jsonb end
      ) e
      where nullif(btrim(e.value), '') is not null
      order by e.key
      limit 1
    ),
    ''
  )
$fn$;

-- ---------------------------------------------------------------------------
-- Modül notları: yönetim tarafı
-- ---------------------------------------------------------------------------

create or replace function public.admin_content_notes_list()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_items jsonb;
begin
  perform public.admin_require('settings.view');

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'module', n.module,
    'severity', n.severity,
    'title', n.title,
    'body', n.body,
    'active', n.active,
    'starts_at', n.starts_at,
    'ends_at', n.ends_at,
    'sort_order', n.sort_order,
    'updated_at', n.updated_at,
    'updated_by', n.updated_by,
    'state', case
      when not n.active then 'inactive'
      when n.starts_at is not null and n.starts_at > now() then 'scheduled'
      when n.ends_at is not null and n.ends_at <= now() then 'expired'
      else 'live'
    end
  ) order by n.module, n.sort_order, n.created_at), '[]'::jsonb)
  into v_items
  from public.content_notes n;

  return jsonb_build_object('items', v_items);
end;
$fn$;

create or replace function public.admin_content_note_save(
  p_id uuid default null,
  p_module text default 'wallet',
  p_severity text default 'info',
  p_title jsonb default '{}'::jsonb,
  p_body jsonb default '{}'::jsonb,
  p_active boolean default true,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_sort_order integer default 0,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_module text := lower(btrim(coalesce(p_module, '')));
  v_severity text := lower(btrim(coalesce(p_severity, 'info')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_title jsonb := '{}'::jsonb;
  v_body jsonb := '{}'::jsonb;
  v_before jsonb;
  v_row public.content_notes;
  v_old public.content_notes;
  v_k text;
  v_v text;
begin
  perform public.admin_require('settings.manage');

  if v_module not in ('wallet', 'invite', 'agency') then
    raise exception 'invalid_module' using errcode = '22023';
  end if;
  if v_severity not in ('info', 'warning', 'critical') then
    raise exception 'invalid_severity' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if p_starts_at is not null and p_ends_at is not null and p_ends_at <= p_starts_at then
    raise exception 'invalid_note_window' using errcode = '22023';
  end if;

  if p_title is not null and jsonb_typeof(p_title) = 'object' then
    for v_k, v_v in
      select lower(btrim(e.key)), left(btrim(coalesce(e.value, '')), 200)
      from jsonb_each_text(p_title) e
    loop
      if v_k ~ '^[a-z]{2,5}$' and char_length(v_v) > 0 then
        v_title := v_title || jsonb_build_object(v_k, v_v);
      end if;
    end loop;
  end if;

  if p_body is not null and jsonb_typeof(p_body) = 'object' then
    for v_k, v_v in
      select lower(btrim(e.key)), left(btrim(coalesce(e.value, '')), 2000)
      from jsonb_each_text(p_body) e
    loop
      if v_k ~ '^[a-z]{2,5}$' and char_length(v_v) > 0 then
        v_body := v_body || jsonb_build_object(v_k, v_v);
      end if;
    end loop;
  end if;

  if v_body = '{}'::jsonb then
    raise exception 'content_note_body_required' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.content_notes (
      module, severity, title, body, active, starts_at, ends_at, sort_order, created_by, updated_by
    )
    values (
      v_module, v_severity, v_title, v_body, coalesce(p_active, true),
      p_starts_at, p_ends_at, coalesce(p_sort_order, 0), auth.uid(), auth.uid()
    )
    returning * into v_row;

    perform public.admin_log(
      'content_note.created', 'content_notes', v_row.id::text,
      null, to_jsonb(v_row), v_reason
    );
  else
    select * into v_old from public.content_notes where id = p_id for update;
    if not found then
      raise exception 'content_note_not_found' using errcode = 'P0002';
    end if;
    v_before := to_jsonb(v_old);

    update public.content_notes
       set module = v_module,
           severity = v_severity,
           title = v_title,
           body = v_body,
           active = coalesce(p_active, true),
           starts_at = p_starts_at,
           ends_at = p_ends_at,
           sort_order = coalesce(p_sort_order, 0),
           updated_by = auth.uid(),
           updated_at = now()
     where id = p_id
    returning * into v_row;

    perform public.admin_log(
      'content_note.updated', 'content_notes', v_row.id::text,
      v_before, to_jsonb(v_row), v_reason
    );
  end if;

  return to_jsonb(v_row);
end;
$fn$;

create or replace function public.admin_content_note_delete(p_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_row public.content_notes;
begin
  perform public.admin_require('settings.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select * into v_row from public.content_notes where id = p_id for update;
  if not found then
    raise exception 'content_note_not_found' using errcode = 'P0002';
  end if;

  delete from public.content_notes where id = p_id;

  perform public.admin_log(
    'content_note.deleted', 'content_notes', p_id::text,
    to_jsonb(v_row), null, v_reason
  );

  return jsonb_build_object('deleted', true);
end;
$fn$;

-- ---------------------------------------------------------------------------
-- Canlı metin ezmeleri: yönetim tarafı
-- ---------------------------------------------------------------------------

create or replace function public.admin_content_texts_list()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_items jsonb;
begin
  perform public.admin_require('localization.view');

  select coalesce(jsonb_agg(jsonb_build_object(
    'key', o.key,
    'locale', o.locale,
    'module', o.module,
    'override_text', o.override_text,
    'active', o.active,
    'updated_at', o.updated_at,
    'updated_by', o.updated_by
  ) order by o.module, o.key, o.locale), '[]'::jsonb)
  into v_items
  from public.content_text_overrides o;

  return jsonb_build_object('items', v_items);
end;
$fn$;

create or replace function public.admin_content_text_save(
  p_key text,
  p_locale text,
  p_override_text text,
  p_active boolean default true,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_key text := btrim(coalesce(p_key, ''));
  v_locale text := lower(btrim(coalesce(p_locale, '')));
  v_text text := btrim(coalesce(p_override_text, ''));
  v_module text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('localization.manage');

  if v_key !~ '^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$' or char_length(v_key) > 80 then
    raise exception 'invalid_text_key' using errcode = '22023';
  end if;

  v_module := public.content_text_module(v_key);
  if v_module is null then
    raise exception 'content_text_key_not_allowed' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.supported_languages l where l.code = v_locale and l.active
  ) then
    raise exception 'invalid_locale' using errcode = '22023';
  end if;

  if char_length(v_text) < 1 or char_length(v_text) > 2000 then
    raise exception 'invalid_text' using errcode = '22023';
  end if;

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select to_jsonb(o) into v_before
  from public.content_text_overrides o
  where o.key = v_key and o.locale = v_locale;

  insert into public.content_text_overrides (
    key, locale, module, override_text, active, updated_by, created_at, updated_at
  )
  values (
    v_key, v_locale, v_module, v_text, coalesce(p_active, true), auth.uid(), now(), now()
  )
  on conflict (key, locale) do update
    set module = excluded.module,
        override_text = excluded.override_text,
        active = excluded.active,
        updated_by = auth.uid(),
        updated_at = now()
  returning to_jsonb(content_text_overrides.*) into v_after;

  perform public.admin_log(
    'content_text.saved', 'content_text_overrides', v_key || ':' || v_locale,
    v_before, v_after, v_reason
  );

  return v_after;
end;
$fn$;

create or replace function public.admin_content_text_delete(p_key text, p_locale text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_key text := btrim(coalesce(p_key, ''));
  v_locale text := lower(btrim(coalesce(p_locale, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
begin
  perform public.admin_require('localization.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select to_jsonb(o) into v_before
  from public.content_text_overrides o
  where o.key = v_key and o.locale = v_locale
  for update;

  if v_before is null then
    raise exception 'content_text_not_found' using errcode = 'P0002';
  end if;

  delete from public.content_text_overrides where key = v_key and locale = v_locale;

  perform public.admin_log(
    'content_text.deleted', 'content_text_overrides', v_key || ':' || v_locale,
    v_before, null, v_reason
  );

  return jsonb_build_object('deleted', true);
end;
$fn$;

-- ---------------------------------------------------------------------------
-- Uygulama okuma ucu (anon + authenticated)
-- ---------------------------------------------------------------------------

create or replace function public.app_content_bundle(p_locale text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_locale text := lower(btrim(coalesce(p_locale, 'en')));
  v_notes jsonb;
  v_texts jsonb;
begin
  if v_locale !~ '^[a-z]{2,5}$' then
    v_locale := 'en';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'module', n.module,
    'severity', n.severity,
    'title', public.content_pick_text(n.title, v_locale),
    'body', public.content_pick_text(n.body, v_locale)
  ) order by n.module, n.sort_order, n.created_at), '[]'::jsonb)
  into v_notes
  from public.content_notes n
  where n.active
    and (n.starts_at is null or n.starts_at <= now())
    and (n.ends_at is null or n.ends_at > now())
    and public.content_pick_text(n.body, v_locale) <> '';

  select coalesce(jsonb_object_agg(o.key, o.override_text), '{}'::jsonb)
  into v_texts
  from public.content_text_overrides o
  where o.active and o.locale = v_locale;

  return jsonb_build_object('locale', v_locale, 'notes', v_notes, 'texts', v_texts);
end;
$fn$;

-- Yetkiler: iç yardımcılar kapalı, admin RPC'leri authenticated, okuma ucu anon + authenticated.
revoke all on function public.content_text_module(text) from public, anon, authenticated;
revoke all on function public.content_pick_text(jsonb, text) from public, anon, authenticated;

revoke all on function public.admin_content_notes_list() from public, anon;
revoke all on function public.admin_content_note_save(uuid, text, text, jsonb, jsonb, boolean, timestamptz, timestamptz, integer, text) from public, anon;
revoke all on function public.admin_content_note_delete(uuid, text) from public, anon;
revoke all on function public.admin_content_texts_list() from public, anon;
revoke all on function public.admin_content_text_save(text, text, text, boolean, text) from public, anon;
revoke all on function public.admin_content_text_delete(text, text, text) from public, anon;

grant execute on function public.admin_content_notes_list() to authenticated;
grant execute on function public.admin_content_note_save(uuid, text, text, jsonb, jsonb, boolean, timestamptz, timestamptz, integer, text) to authenticated;
grant execute on function public.admin_content_note_delete(uuid, text) to authenticated;
grant execute on function public.admin_content_texts_list() to authenticated;
grant execute on function public.admin_content_text_save(text, text, text, boolean, text) to authenticated;
grant execute on function public.admin_content_text_delete(text, text, text) to authenticated;

revoke all on function public.app_content_bundle(text) from public;
grant execute on function public.app_content_bundle(text) to anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270416000000', 'live_content_center')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
