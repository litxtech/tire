-- Uygulamanın açılışta hangi ekranda duracağı yönetici panelinden canlı yönetilir.
-- Yedek ekran, seçilen ekran Özellik Kontrolü ile kapatılmışsa kullanılır.
-- Uygulanma biçimi: her açılışta, yalnızca ilk açılışta veya kullanıcının son
-- kullandığı sekmeyi sürdürerek. İstemci bu ayarı get_app_launch_config() ile okur.

alter table public.platform_settings
  add column if not exists app_launch_screen text not null default 'discover';

alter table public.platform_settings
  add column if not exists app_launch_fallback_screen text not null default 'discover';

alter table public.platform_settings
  add column if not exists app_launch_mode text not null default 'every_open';

alter table public.platform_settings
  drop constraint if exists platform_settings_app_launch_screen_check;
alter table public.platform_settings
  add constraint platform_settings_app_launch_screen_check
  check (
    app_launch_screen in (
      'discover', 'feed', 'messages', 'profile', 'notifications', 'calls', 'wallet',
      'tasks', 'star', 'vip', 'friends', 'wealth', 'frames', 'invite', 'world_clock',
      'help', 'settings'
    )
  );

alter table public.platform_settings
  drop constraint if exists platform_settings_app_launch_fallback_check;
alter table public.platform_settings
  add constraint platform_settings_app_launch_fallback_check
  check (
    app_launch_fallback_screen in (
      'discover', 'feed', 'messages', 'profile', 'notifications', 'calls', 'wallet',
      'tasks', 'star', 'vip', 'friends', 'wealth', 'frames', 'invite', 'world_clock',
      'help', 'settings'
    )
  );

alter table public.platform_settings
  drop constraint if exists platform_settings_app_launch_mode_check;
alter table public.platform_settings
  add constraint platform_settings_app_launch_mode_check
  check (app_launch_mode in ('every_open', 'first_open', 'resume_last'));

-- İstemci okuması: oturum beklenmez, anon da çağırabilir (platform_settings satırı
-- istemciye kapalıdır; güvenlik tanımlayıcı fonksiyonla sağlanır).
create or replace function public.get_app_launch_config()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'screen', ps.app_launch_screen,
        'fallback_screen', ps.app_launch_fallback_screen,
        'mode', ps.app_launch_mode,
        'updated_at', ps.updated_at
      )
      from public.platform_settings ps
      where ps.id = 1
    ),
    jsonb_build_object(
      'screen', 'discover',
      'fallback_screen', 'discover',
      'mode', 'every_open',
      'updated_at', null
    )
  );
$$;

revoke all on function public.get_app_launch_config() from public, anon;
grant execute on function public.get_app_launch_config() to anon, authenticated;

create or replace function public.admin_set_app_launch(
  p_screen text,
  p_fallback_screen text,
  p_mode text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_screen text := lower(btrim(coalesce(p_screen, '')));
  v_fallback text := lower(btrim(coalesce(p_fallback_screen, '')));
  v_mode text := lower(btrim(coalesce(p_mode, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before record;
  v_after record;
begin
  perform public.admin_require('settings.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  if v_screen not in (
    'discover', 'feed', 'messages', 'profile', 'notifications', 'calls', 'wallet',
    'tasks', 'star', 'vip', 'friends', 'wealth', 'frames', 'invite', 'world_clock',
    'help', 'settings'
  ) then
    raise exception 'invalid_launch_screen' using errcode = '22023';
  end if;

  if v_fallback not in (
    'discover', 'feed', 'messages', 'profile', 'notifications', 'calls', 'wallet',
    'tasks', 'star', 'vip', 'friends', 'wealth', 'frames', 'invite', 'world_clock',
    'help', 'settings'
  ) then
    raise exception 'invalid_launch_fallback' using errcode = '22023';
  end if;

  if v_mode not in ('every_open', 'first_open', 'resume_last') then
    raise exception 'invalid_launch_mode' using errcode = '22023';
  end if;

  select ps.app_launch_screen, ps.app_launch_fallback_screen, ps.app_launch_mode
  into v_before
  from public.platform_settings ps
  where ps.id = 1
  for update;

  update public.platform_settings
  set app_launch_screen = v_screen,
      app_launch_fallback_screen = v_fallback,
      app_launch_mode = v_mode
  where id = 1
  returning
    app_launch_screen as screen,
    app_launch_fallback_screen as fallback_screen,
    app_launch_mode as mode,
    updated_at as updated_at
  into v_after;

  perform public.admin_log(
    'app_launch_updated',
    'platform_settings',
    '1',
    jsonb_build_object(
      'screen', v_before.app_launch_screen,
      'fallback_screen', v_before.app_launch_fallback_screen,
      'mode', v_before.app_launch_mode
    ),
    jsonb_build_object(
      'screen', v_after.screen,
      'fallback_screen', v_after.fallback_screen,
      'mode', v_after.mode
    ),
    v_reason
  );

  return jsonb_build_object(
    'screen', v_after.screen,
    'fallback_screen', v_after.fallback_screen,
    'mode', v_after.mode,
    'updated_at', v_after.updated_at
  );
end;
$$;

revoke all on function public.admin_set_app_launch(text, text, text, text) from public, anon;
grant execute on function public.admin_set_app_launch(text, text, text, text) to authenticated;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228600000', 'app_launch_screen')
on conflict (version) do nothing;
