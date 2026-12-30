-- Silinmiş hesap fotoğrafı raporlama RPC'sine parametre varsayılanları.
--
-- Neden: `report_deleted_avatar_result` altı parametreyle ve DEFAULT'suz
-- oluşturulmuştu. PostgREST, adla (named) çağrılarda parametre kümesi birebir
-- eşleşmezse fonksiyonu şema katalogunda bulamaz ve 404 PGRST202 döndürür.
-- Worker'ın hata yolları yalnızca p_user_id / p_ok / p_error gönderdiği için
-- 2026-12-26 16:50 UTC kron dalgasında 4 iş 'processing' durumunda kilitli
-- kaldı; sonuç hiçbir zaman yazılamadı. Worker tarafı düzeltildi (altı argüman
-- de gönderiliyor), bu göç aynı hatanın tekrarını imkânsız kılıyor: bundan
-- sonra çağıran, boş bırakılan alanlar NULL sayılarak eksik argümanla
-- çağırabilir.
--
-- Gövde, canlıdan alınan `report_deleted_avatar_result` tanımının birebir
-- aynısıdır; yalnızca son beş parametreye DEFAULT NULL eklenmiştir. Davranış,
-- durum makinesi (done / skipped / missing / failed) ve kısıtlar değişmez.

begin;

create or replace function public.report_deleted_avatar_result(
  p_user_id uuid,
  p_ok boolean,
  p_content_type text default null,
  p_data_base64 text default null,
  p_resolved_key text default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_bytes bytea;
  v_type text := lower(btrim(coalesce(p_content_type, '')));
  v_error text := left(nullif(btrim(coalesce(p_error, '')), ''), 200);
begin
  if p_user_id is null then
    return;
  end if;

  if p_ok then
    v_bytes := decode(coalesce(p_data_base64, ''), 'base64');

    if v_bytes is null or octet_length(v_bytes) = 0 then
      update public.deleted_user_media
         set status = 'skipped', error = 'empty_payload', updated_at = now()
       where user_id = p_user_id;
      return;
    end if;

    -- Tavan 1 MB: panel bunu her açışta base64 olarak indirecek; tablo
    -- şişmesin diye fotoğrafı küçültülmüş haliyle saklıyoruz.
    if octet_length(v_bytes) > 1048576 then
      update public.deleted_user_media
         set status = 'skipped',
             error = 'too_large',
             bytes_len = octet_length(v_bytes),
             updated_at = now()
       where user_id = p_user_id;
      return;
    end if;

    if v_type not in ('image/jpeg', 'image/png', 'image/webp') then
      update public.deleted_user_media
         set status = 'skipped', error = 'not_an_image', updated_at = now()
       where user_id = p_user_id;
      return;
    end if;

    update public.deleted_user_media
       set status = 'done',
           content_type = v_type,
           image = v_bytes,
           bytes_len = octet_length(v_bytes),
           source_key = coalesce(nullif(btrim(coalesce(p_resolved_key, '')), ''), source_key),
           error = null,
           archived_at = now(),
           updated_at = now()
     where user_id = p_user_id;
    return;
  end if;

  -- Kalıcı nedenler yeniden denenmez; ağ/servis hataları 1 saat sonra tekrar.
  if v_error in ('object_missing', 'not_an_image', 'too_large', 'no_source',
                 'fetch_limit', 'invalid_key', 'archive_bucket_missing') then
    update public.deleted_user_media
       set status = case
                      when v_error = 'object_missing' then 'missing'
                      else 'skipped'
                    end,
           error = v_error,
           updated_at = now()
     where user_id = p_user_id;
    return;
  end if;

  update public.deleted_user_media
     set status = 'failed',
         error = v_error,
         next_attempt_at = now() + interval '1 hour',
         updated_at = now()
   where user_id = p_user_id;
end;
$function$;

-- Yetkiler önceki haliyle aynı: yalnızca service_role yazar, anonim/istemci
-- tarafı bu uç noktaya dokunamaz.
revoke all on function public.report_deleted_avatar_result(uuid, boolean, text, text, text, text) from public;
revoke all on function public.report_deleted_avatar_result(uuid, boolean, text, text, text, text) from anon, authenticated;
grant execute on function public.report_deleted_avatar_result(uuid, boolean, text, text, text, text) to service_role;

commit;

-- Migration version row
-- insert into supabase_migrations.schema_migrations (version, name) values ('20270230310000', 'deleted_avatar_report_defaults');
