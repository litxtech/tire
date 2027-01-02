-- Görüntülü görüşme ekranının yerleşim stüdyosuna açılması.
--
-- Canlı görüşme ekranındaki kontroller (coin, küçült, bildir, kamera çevir,
-- kamera, bitir, mesaj çubuğu, ses, hediye) yayınlanan yerleşim belgesiyle
-- taşınabilir, boyutlandırılabilir ve serbest konuma alınabilir. Bu belge
-- yalnızca görünüm/yerleşimdir; LiveKit bağlantısı, video/ses hattı ve fatura
-- akışı belgeden okunmaz. Görüşmeyi bitirme düğmesi hiçbir belgeyle
-- gizlenemez; doğrulayıcı bu kaydı her zaman görünür olarak temizler.

create or replace function public.app_layout_validate(p_doc jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_nodes jsonb;
  v_node jsonb;
  v_key text;
  v_screen text;
  v_zone text;
  v_place text;
  v_size text;
  v_shape text;
  v_float jsonb;
  v_clean jsonb := '[]'::jsonb;
  v_seen text[] := '{}';
  v_count integer;
begin
  if p_doc is null or jsonb_typeof(p_doc) <> 'object' then
    raise exception 'invalid_layout_doc' using errcode = '22023';
  end if;

  v_nodes := p_doc -> 'nodes';
  if jsonb_typeof(v_nodes) <> 'array' then
    raise exception 'invalid_layout_doc' using errcode = '22023';
  end if;

  select count(*) into v_count from jsonb_array_elements(v_nodes);
  if v_count > 400 then
    raise exception 'layout_too_large' using errcode = '22023';
  end if;

  for v_node in select value from jsonb_array_elements(v_nodes) loop
    if jsonb_typeof(v_node) <> 'object' then
      raise exception 'invalid_layout_node' using errcode = '22023';
    end if;

    v_key := lower(btrim(coalesce(v_node ->> 'key', '')));
    if char_length(v_key) < 3 or char_length(v_key) > 80
       or v_key !~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$' then
      raise exception 'invalid_layout_key' using errcode = '22023';
    end if;

    if v_key = any (v_seen) then
      raise exception 'duplicate_layout_key' using errcode = '22023';
    end if;
    v_seen := array_append(v_seen, v_key);

    v_screen := lower(btrim(coalesce(v_node ->> 'screen', '')));
    if v_screen not in ('tabs', 'discover', 'profile', 'call') then
      raise exception 'invalid_layout_screen' using errcode = '22023';
    end if;

    v_zone := lower(btrim(coalesce(v_node ->> 'zone', '')));
    if v_zone !~ '^[a-z][a-z0-9_.]{1,39}$' then
      raise exception 'invalid_layout_zone' using errcode = '22023';
    end if;

    v_place := lower(btrim(coalesce(v_node ->> 'place', 'flow')));
    if v_place not in ('flow', 'float') then
      raise exception 'invalid_layout_place' using errcode = '22023';
    end if;

    v_size := lower(btrim(coalesce(v_node ->> 'size', '')));
    if v_size <> '' and v_size not in ('sm', 'md', 'lg') then
      raise exception 'invalid_layout_size' using errcode = '22023';
    end if;

    v_shape := lower(btrim(coalesce(v_node ->> 'shape', '')));
    if v_shape <> '' and v_shape not in (
      'default', 'pill', 'circle', 'card', 'strip', 'window', 'tile', 'chip', 'compact', 'wide'
    ) then
      raise exception 'invalid_layout_shape' using errcode = '22023';
    end if;

    -- Serbest konum: yüzde tabanlı, güvenli alan içinde tutulur.
    if v_place = 'float' then
      v_float := v_node -> 'float';
      if jsonb_typeof(v_float) <> 'object' then
        raise exception 'invalid_layout_position' using errcode = '22023';
      end if;
      if (v_float ->> 'x')::numeric is null
         or (v_float ->> 'y')::numeric is null
         or (v_float ->> 'x')::numeric < 0 or (v_float ->> 'x')::numeric > 100
         or (v_float ->> 'y')::numeric < 0 or (v_float ->> 'y')::numeric > 100 then
        raise exception 'invalid_layout_position' using errcode = '22023';
      end if;
      if v_float ? 'w'
         and ((v_float ->> 'w')::numeric < 10 or (v_float ->> 'w')::numeric > 100) then
        raise exception 'invalid_layout_position' using errcode = '22023';
      end if;
    else
      v_float := null;
    end if;

    v_clean := v_clean || jsonb_strip_nulls(jsonb_build_object(
      'key', v_key,
      'screen', v_screen,
      'zone', v_zone,
      'order', case
        when jsonb_typeof(v_node -> 'order') = 'number'
          then least(greatest(floor((v_node ->> 'order')::numeric)::int, 0), 9999)
        else 0
      end,
      'visible', case
        when v_key = 'call.end' then true
        else coalesce((v_node ->> 'visible')::boolean, true)
      end,
      'place', v_place,
      'size', nullif(v_size, ''),
      'shape', nullif(v_shape, ''),
      'label_tr', case
        when char_length(btrim(coalesce(v_node ->> 'label_tr', ''))) between 1 and 40
        then btrim(v_node ->> 'label_tr')
        else null
      end,
      'label_en', case
        when char_length(btrim(coalesce(v_node ->> 'label_en', ''))) between 1 and 40
        then btrim(v_node ->> 'label_en')
        else null
      end,
      'float', case when v_float is null then null else jsonb_strip_nulls(jsonb_build_object(
        'x', round(((v_float ->> 'x')::numeric)::numeric, 2),
        'y', round(((v_float ->> 'y')::numeric)::numeric, 2),
        'w', case when v_float ? 'w'
                  then round(((v_float ->> 'w')::numeric)::numeric, 2)
                  else null end
      )) end
    ));
  end loop;

  return jsonb_build_object('version', 1, 'nodes', v_clean);
end;
$$;

revoke all on function public.app_layout_validate(jsonb) from public, anon, authenticated;
