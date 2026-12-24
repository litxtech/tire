-- SIGO Özel Koleksiyon — yönetici incelemesi (denetim).
--
-- İstenen: yönetici, bir kullanıcının özel fotoğraf ilanının içeriğini
-- denetleyebilsin; inceleme ilanı BOZMASIN (durum, satış, şikâyet sayacı,
-- updated_at hiçbir şekilde değişmesin).
--
-- Tasarım kararları:
--   * Yalnızca okuma. Bu migration ne tablo ne tetikleyici değiştirir; UPDATE
--     /DELETE üreten hiçbir fonksiyon eklenmez. Kaldırma kararı mevcut
--     Şikâyet/Takedown akışında verilmeye devam eder.
--   * Yetki: mevcut reports.view (Moderasyon grubu). Şikâyetçiler zaten
--     ilanın başlık/metin/önizleme bilgilerini görüyor; denetim için
--     orijinalin tamamı aynı yetkiyle açılır. Yeni bir yetim izin yerine
--     katalogda var olan bir kod kullanılır.
--   * Orijinal dosya R2 arşivindedir (private/<uid>/...). private_photo_access
--     nasıl yalnızca satıcı/alıcıya akıtıyorsa, admin_private_photo_access de
--     anahtarı SADECE Worker'a verir; istemci ham anahtarı görmez, yalnızca
--     Worker'ın /admin/private-photo/<id> ucundan Bearer jetonuyla çeker.
--   * İnceleme kaydı: admin_get_private_photo her açılışı
--     admin_audit_log'a 'private_photo_reviewed' olarak yazar (kim, hangi
--     ilan, ne zaman, ip/user-agent admin_log'dan gelir). Görüntü akıtma ucu
--     STABLE ve yazmasızdır; böylece ekran yenilemeleri denetim kaydını
--     spamlemez.

-- ---------------------------------------------------------------------------
-- 1) İlan listesi (salt okunur)
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_private_photos(
  p_status text default null,
  p_query text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  perform public.admin_require('reports.view');

  if v_status is not null and v_status not in ('active', 'sold', 'withdrawn', 'removed') then
    raise exception 'invalid_status';
  end if;

  select count(*)
  into v_total
  from public.private_photos ph
  join public.profiles su on su.id = ph.seller_id
  left join public.profiles bu on bu.id = ph.buyer_id
  where (v_status is null or ph.status = v_status)
    and (v_query is null
         or ph.caption ilike '%' || v_query || '%'
         or su.username ilike '%' || v_query || '%'
         or bu.username ilike '%' || v_query || '%'
         or ph.id::text = v_query);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      ph.id,
      ph.seller_id,
      su.username as seller_username,
      su.avatar_url as seller_avatar_url,
      coalesce(su.identity_verified, false) as seller_verified,
      ph.buyer_id,
      bu.username as buyer_username,
      ph.caption,
      ph.price_coins,
      ph.status,
      nullif(ph.preview_url, '') as preview_url,
      ph.original_key <> '' as has_original,
      ph.report_count,
      ph.created_at,
      ph.sold_at,
      ph.removed_at,
      ph.removal_reason,
      (
        select count(*)
        from public.reports r
        where r.content_type = 'private_photo'
          and r.content_id = ph.id
          and r.status in ('open', 'reviewing')
      ) as open_reports,
      (
        select count(*)
        from public.screenshot_attempts sa
        where sa.entity_type = 'private_photo'
          and sa.entity_id = ph.id::text
      ) as screenshot_attempts
    from public.private_photos ph
    join public.profiles su on su.id = ph.seller_id
    left join public.profiles bu on bu.id = ph.buyer_id
    where (v_status is null or ph.status = v_status)
      and (v_query is null
           or ph.caption ilike '%' || v_query || '%'
           or su.username ilike '%' || v_query || '%'
           or bu.username ilike '%' || v_query || '%'
           or ph.id::text = v_query)
    order by ph.created_at desc, ph.id desc
    limit v_limit
    offset v_offset
  ) t;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_list_private_photos(text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_private_photos(text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) İlan detayı + inceleme kaydının yazıldığı tek yer
-- ---------------------------------------------------------------------------

create or replace function public.admin_get_private_photo(p_photo_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_photo public.private_photos;
  v_detail jsonb;
begin
  perform public.admin_require('reports.view');

  if p_photo_id is null then
    raise exception 'photo_not_found';
  end if;

  select * into v_photo from public.private_photos where id = p_photo_id;
  if not found then
    raise exception 'photo_not_found';
  end if;

  select jsonb_build_object(
    'id', ph.id,
    'seller_id', ph.seller_id,
    'seller', jsonb_build_object(
      'id', su.id,
      'username', su.username,
      'avatar_url', su.avatar_url,
      'verified', coalesce(su.identity_verified, false),
      'country_code', su.country_code,
      'account_status', pp_s.status::text
    ),
    'buyer_id', ph.buyer_id,
    'buyer_username', bu.username,
    'caption', ph.caption,
    'price_coins', ph.price_coins,
    'status', ph.status,
    'preview_url', nullif(ph.preview_url, ''),
    'has_original', ph.original_key <> '',
    'content_type', ph.original_content_type,
    'report_count', ph.report_count,
    'created_at', ph.created_at,
    'updated_at', ph.updated_at,
    'sold_at', ph.sold_at,
    'removed_at', ph.removed_at,
    'removal_reason', ph.removal_reason,
    'purchase', (
      select jsonb_build_object(
        'id', pu.id,
        'buyer_id', pu.buyer_id,
        'price_coins', pu.price_coins,
        'seller_coins', pu.seller_coins,
        'commission_coins', pu.commission_coins,
        'bonus_coins_spent', pu.bonus_coins_spent,
        'purchased_coins_spent', pu.purchased_coins_spent,
        'created_at', pu.created_at
      )
      from public.private_photo_purchases pu
      where pu.photo_id = ph.id
    ),
    'reports', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'status', r.status::text,
          'reason', r.reason::text,
          'details', r.details,
          'priority', r.priority,
          'reporter_username', rp.username,
          'created_at', r.created_at,
          'resolution', r.resolution,
          'resolved_at', r.resolved_at
        )
        order by r.created_at desc
      )
      from public.reports r
      join public.profiles rp on rp.id = r.reporter_id
      where r.content_type = 'private_photo'
        and r.content_id = ph.id
    ), '[]'::jsonb),
    'screenshot_attempts', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', sa.id,
          'username', sa.username,
          'target_username', sa.target_username,
          'surface', sa.surface,
          'platform', sa.platform,
          'protection_state', sa.protection_state,
          'created_at', sa.created_at
        )
        order by sa.created_at desc
      )
      from (
        select *
        from public.screenshot_attempts
        where entity_type = 'private_photo'
          and entity_id = ph.id::text
        order by created_at desc
        limit 10
      ) sa
    ), '[]'::jsonb)
  )
  into v_detail
  from public.private_photos ph
  join public.profiles su on su.id = ph.seller_id
  left join public.profiles_private pp_s on pp_s.user_id = ph.seller_id
  left join public.profiles bu on bu.id = ph.buyer_id
  where ph.id = p_photo_id;

  perform public.admin_log(
    'private_photo_reviewed',
    'private_photos',
    p_photo_id::text,
    null,
    jsonb_build_object(
      'status', v_photo.status,
      'seller_id', v_photo.seller_id,
      'buyer_id', v_photo.buyer_id,
      'price_coins', v_photo.price_coins,
      'report_count', v_photo.report_count,
      'has_original', v_photo.original_key <> ''
    ),
    null
  );

  return v_detail;
end;
$$;

revoke all on function public.admin_get_private_photo(uuid) from public, anon;
grant execute on function public.admin_get_private_photo(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Orijinal içerik yetkisi (yalnızca Worker çağırır; istemciye açılmaz)
-- ---------------------------------------------------------------------------

create or replace function public.admin_private_photo_access(p_photo_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_photo public.private_photos;
begin
  if p_photo_id is null then
    return jsonb_build_object('allowed', false, 'error', 'not_found');
  end if;

  begin
    perform public.admin_require('reports.view');
  exception when others then
    return jsonb_build_object('allowed', false, 'error', 'forbidden');
  end;

  select * into v_photo from public.private_photos where id = p_photo_id;
  if not found or v_photo.original_key = '' then
    return jsonb_build_object('allowed', false, 'error', 'not_found');
  end if;

  -- İnceleme salt okunur olduğu için kaldırılmış/çekilmiş ilanlar da
  -- denetlenebilir; dosya arşivden silinmişse Worker 404 döner.
  return jsonb_build_object(
    'allowed', true,
    'original_key', v_photo.original_key,
    'content_type', v_photo.original_content_type,
    'status', v_photo.status
  );
end;
$$;

revoke all on function public.admin_private_photo_access(uuid) from public, anon;
grant execute on function public.admin_private_photo_access(uuid) to authenticated, service_role;

comment on function public.admin_list_private_photos(text, text, integer, integer) is
  'Moderatörler için özel fotoğraf ilan listesi; salt okunur, rapor/ekran görüntüsü sayaçlarıyla.';
comment on function public.admin_get_private_photo(uuid) is
  'Özel fotoğraf ilanı detayı; her açılış admin_audit_log''a private_photo_reviewed olarak yazılır.';
comment on function public.admin_private_photo_access(uuid) is
  'Yönetici orijinal erişim yetkisi; anahtarı yalnızca medya Worker''ı görür.';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270228650000', 'admin_private_photo_review')
on conflict (version) do nothing;
