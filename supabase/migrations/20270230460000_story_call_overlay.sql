-- Hikâye "Ara" düğmesi katmanı (her kullanıcı) + metin puntosu sunucu kırpma.
--
-- Katman sözleşmesi:
--   { "t": "call", "x": 0..1, "y": 0..1, "s": 0.30..0.95, "m": 1..60 }
-- `s` düğmenin medya kutusu genişliğine oranıdır (varsayılan 0.55), `m` hikâye
-- sahibinin yazdığı dakika etiketidir (varsayılan 10). İstemcide iki parmakla
-- büyütülüp küçültülür, serbestçe taşınır; izleyici düğmeye dokununca hikâye
-- sahibini arar. `call` türü herkese açıktır (mağaza rozetindeki yönetici kapısı
-- yoktur).
--
-- Metin katmanı `s` değeri artık punto olarak 12..140 aralığına kırpılır;
-- istemcide metin büyüklük düğmeleri kaldırıldığı için ölçek iki parmakla
-- değişir ve sunucu da aynı sınırı uygular.
--
-- Fonksiyon gövdesi canlı tanımla (2026-12-26, store dalı dâhil) birebir
-- aynıdır; tek fark metin `s` kırpması ve `call` dalıdır.
-- (Canlı tanım: supabase/.tmp/live-story_validate_overlays.before-call.sql)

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
  v_minutes double precision;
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
          's', least(140, greatest(12, coalesce(v_size, 20))),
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
      elsif v_type = 'call' then
        begin
          v_scale := nullif(v_item ->> 's', '')::double precision;
          v_minutes := nullif(v_item ->> 'm', '')::double precision;
        exception when others then
          v_scale := null;
          v_minutes := null;
        end;
        -- Mağazadaki NaN kuralı burada da geçerli: açık NaN karşılaştırması.
        if v_scale is null or v_scale = 'NaN'::double precision then
          v_scale := 0.55;
        end if;
        if v_minutes is null or v_minutes = 'NaN'::double precision then
          v_minutes := 10;
        end if;
        v_scale := least(0.95, greatest(0.30, v_scale));
        v_minutes := least(60, greatest(1, round(v_minutes)));
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          't', 'call',
          'x', public.story_unit(v_item -> 'x'),
          'y', public.story_unit(v_item -> 'y'),
          's', round(v_scale::numeric, 4),
          'm', v_minutes::integer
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
