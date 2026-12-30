-- Hikâye mağaza rozeti katmanı (App Store + Google Play) — yalnızca yönetici.
--
-- Katman sözleşmesi: { "t": "store", "x": 0..1, "y": 0..1, "s": 0.25..0.95 }
-- `s` rozet satırının medya kutusu genişliğine oranıdır; istemcide iki parmakla
-- büyütülüp küçültülür. Sunucu da aynı aralığa kırpar ve eksik/bozuk değeri
-- varsayılan 0.72'ye çeker.
--
-- Yetki: tür yalnızca yönetici hesabına kabul edilir. Kapı burada, katman
-- doğrulayıcısının içindedir; `story_create` katmanları bu fonksiyondan
-- geçirdiği için istemci gizlemesi tek başına yeterli olmuyordu. Kontrol
-- `public.is_admin()` ile anlık yapılır (profiles_private + admin_members +
-- aktif üyelik + MFA aal2), böylece yetki geri alınınca eski oturum da düşer.
--
-- Fonksiyon gövdesi canlı tanımla birebir aynıdır; tek fark `store` dalıdır.
-- (Canlı tanım 2026-12-26 tarihli dump'tan alındı: supabase/.tmp/live-story_validate_overlays.sql)

begin;

create or replace function public.story_validate_overlays(p_overlays jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_type text;
  v_out jsonb := '[]'::jsonb;
  v_text text;
  v_url text;
  v_lat double precision;
  v_lng double precision;
  v_size integer;
  v_scale double precision;
begin
  if p_overlays is null then
    return '[]'::jsonb;
  end if;
  if jsonb_typeof(p_overlays) <> 'array' then
    raise exception 'invalid_overlays';
  end if;
  if jsonb_array_length(p_overlays) > 16 then
    raise exception 'too_many_overlays';
  end if;

  for v_item in select * from jsonb_array_elements(p_overlays)
  loop
    begin
      if jsonb_typeof(v_item) <> 'object' then
        raise exception 'invalid_overlays';
      end if;
      v_type := v_item ->> 't';

      if v_type = 'text' then
        v_text := left(coalesce(nullif(v_item ->> 'text', ''), ''), 500);
        begin
          v_size := nullif(v_item ->> 's', '')::integer;
        exception when others then
          v_size := null;
        end;
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          't', 'text',
          'text', v_text,
          'x', public.story_unit(v_item -> 'x'),
          'y', public.story_unit(v_item -> 'y'),
          's', coalesce(v_size, 20),
          'c', left(coalesce(nullif(v_item ->> 'c', ''), '#FFFFFF'), 24),
          'bg', nullif(left(coalesce(v_item ->> 'bg', ''), 24), ''),
          'align', case
            when v_item ->> 'align' in ('left', 'center', 'right') then v_item ->> 'align'
            else 'center'
          end
        ));
      elsif v_type = 'location' then
        begin
          v_lat := nullif(v_item ->> 'lat', '')::double precision;
          v_lng := nullif(v_item ->> 'lng', '')::double precision;
        exception when others then
          raise exception 'invalid_overlays';
        end;
        if v_lat is not null and (v_lat < -90 or v_lat > 90) then
          raise exception 'invalid_overlays';
        end if;
        if v_lng is not null and (v_lng < -180 or v_lng > 180) then
          raise exception 'invalid_overlays';
        end if;
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          't', 'location',
          'label', left(coalesce(nullif(v_item ->> 'label', ''), ''), 96),
          'lat', v_lat,
          'lng', v_lng,
          'x', public.story_unit(v_item -> 'x'),
          'y', public.story_unit(v_item -> 'y')
        ));
      elsif v_type = 'link' then
        v_url := btrim(coalesce(v_item ->> 'url', ''));
        -- Yalnızca https kabul edilir; şema taklitlerini engellemek için
        -- küçük harfle yeniden yazılır.
        if char_length(v_url) > 2048 or left(lower(v_url), 8) <> 'https://' then
          raise exception 'invalid_link';
        end if;
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          't', 'link',
          'url', v_url,
          'label', left(coalesce(nullif(v_item ->> 'label', ''), ''), 60),
          'x', public.story_unit(v_item -> 'x'),
          'y', public.story_unit(v_item -> 'y')
        ));
      elsif v_type = 'store' then
        if not public.is_admin() then
          raise exception 'store_forbidden';
        end if;
        begin
          v_scale := nullif(v_item ->> 's', '')::double precision;
        exception when others then
          v_scale := null;
        end;
        -- NaN/eksik ölçek varsayılana döner; istemci aralığı sunucuda da zorlanır.
        -- (Postgres'te NaN kendine eşit ve tüm sayılardan büyük sayılır, o yüzden
        -- `v_scale <> v_scale` yakalamaz; açık NaN karşılaştırması gerekir.)
        if v_scale is null or v_scale = 'NaN'::double precision then
          v_scale := 0.72;
        end if;
        v_scale := least(0.95, greatest(0.25, v_scale));
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          't', 'store',
          'x', public.story_unit(v_item -> 'x'),
          'y', public.story_unit(v_item -> 'y'),
          's', round(v_scale::numeric, 4)
        ));
      else
        raise exception 'invalid_overlays';
      end if;
    exception
      when raise_exception then
        raise;
      when others then
        raise exception 'invalid_overlays';
    end;
  end loop;

  return v_out;
end;
$$;

revoke all on function public.story_validate_overlays(jsonb) from public, anon;
grant execute on function public.story_validate_overlays(jsonb) to service_role;

commit;
