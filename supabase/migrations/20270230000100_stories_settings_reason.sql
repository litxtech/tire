-- 20270230000100_stories_settings_reason.sql
-- Mobil yönetim ekranı hikâye ayarlarını kaydederken gerekçe de gönderiyordu,
-- fakat 20270230000000'deki imza yalnızca `p_patch` alıyordu; PostgREST bu
-- nedenle isteği karşılayamıyordu. Fonksiyon artık ikinci, opsiyonel bir
-- `p_reason` parametresi alıyor ve gerekçe denetim kaydına işleniyor.
--
-- Web paneli gibi tek parametreyle çağıran taraf davranışı değişmez:
-- `p_reason` varsayılanı null olduğu için aynı çağrı aynı sonucu üretir.
begin;

create or replace function public.admin_update_story_settings(
  p_patch jsonb,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('story.manage');
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_patch';
  end if;

  update public.story_settings set
    enabled = coalesce((p_patch ->> 'enabled')::boolean, enabled),
    max_segments = coalesce((p_patch ->> 'max_segments')::smallint, max_segments),
    image_ms = coalesce((p_patch ->> 'image_ms')::integer, image_ms),
    max_video_seconds = coalesce((p_patch ->> 'max_video_seconds')::integer, max_video_seconds),
    max_image_bytes = coalesce((p_patch ->> 'max_image_bytes')::bigint, max_image_bytes),
    max_video_bytes = coalesce((p_patch ->> 'max_video_bytes')::bigint, max_video_bytes),
    daily_limit = coalesce((p_patch ->> 'daily_limit')::smallint, daily_limit),
    link_allowed = coalesce((p_patch ->> 'link_allowed')::boolean, link_allowed),
    location_allowed = coalesce((p_patch ->> 'location_allowed')::boolean, location_allowed),
    ttl_hours = coalesce((p_patch ->> 'ttl_hours')::integer, ttl_hours),
    updated_at = now()
  where id = 1;

  perform public.admin_log(
    'story.settings', 'story_settings', '1', null, p_patch, p_reason
  );

  return public.story_client_settings();
end;
$$;

-- Aynı adda iki imza bırakılmaz; aksi hâlde PostgREST hangi sürümün
-- çağrılacağını şemada netleştiremez. Eski imza bu işlemden önce
-- kaldırıldığı için yetkilendirme yalnızca yeni imzaya verilir.
drop function if exists public.admin_update_story_settings(jsonb);

revoke all on function public.admin_update_story_settings(jsonb, text) from public, anon;
grant execute on function public.admin_update_story_settings(jsonb, text) to authenticated;

notify pgrst, 'reload schema';

commit;
