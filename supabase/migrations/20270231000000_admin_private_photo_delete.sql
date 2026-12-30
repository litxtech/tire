-- ============================================================================
-- Özel fotoğraf ilanını silme yetkisi + yönetici silme RPC'si
-- ============================================================================
--
-- Amaç:
--   * Yöneticilerin admin panelinden bir Özel Koleksiyon ilanını doğrudan
--     "silmesi" (kullanıcı erişimine tamamen kapatması) mümkün olsun.
--   * Bu işlem için ayrı bir `private_photos.delete` izni tanımlanır; rol
--     varsayılanı olarak super_admin, admin ve moderatörlere verilir. İzin
--     sayesinde gerektiğinde destek gibi diğer yöneticilere tek tek de
--     verilebilir/kaldırılabilir.
--   * İşlem yumuşak silmedir: `private_photos.status = 'removed'` yapılır;
--     ilanın herkese açık önizleme adresi (preview_url) temizlenir, satıcıya
--     ait bildirimlerdeki önizleme kaldırılır. Okuma/satın alma/listeleme
--     RPC'leri `removed` ilanı satıcı, alıcı ve diğer tüm kullanıcılardan
--     gizler: detay `photo_not_found` döner, alıcı koleksiyonu ve satıcı
--     satış listesi bu ilanı göstermez. Orijinal dosya arşivde kalır
--     (denetim ve gerekirse hukuki inceleme için); satıcıya bildirim
--     gönderilmez. Mali kayıtlar (coin_ledger / satın alma) korunur.
--   * `coin_ledger` ve `private_photo_purchases` yabancı anahtarları silmeyi
--     engellediğinden satır gerçekten DELETE edilmez; mevcut şikâyet
--     kaldırma akışıyla (admin_decide_feed_report) aynı durum geçişi
--     kullanılır.
--   * İlanın açık/incelemedeki şikâyetleri, diğer içerik kaldırma
--     akışlarındaki gibi "İçerik kaldırıldı: <gerekçe>" sonucuyla kapatılır.
--   * Karar, orijinal R2 anahtarı (original_key) hariç tutularak
--     `admin_audit_log` tablosuna `private_photo.delete` olarak yazılır.
--
-- Yeni fonksiyon/izin; paylaşılan okuma fonksiyonları canlı tanımlarıyla
-- aynı imzayı koruyarak yalnızca `removed` ilanı gizleyecek şekilde yeniden
-- tanımlanır.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Yetki kataloğu + rol atamaları
-- ---------------------------------------------------------------------------
insert into public.admin_permissions_catalog (permission, description)
values (
  'private_photos.delete',
  'Özel fotoğraf ilanlarını silme (kullanıcı erişimini kapatma)'
)
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'private_photos.delete'),
  ('admin', 'private_photos.delete'),
  ('moderator', 'private_photos.delete')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2) Yönetici silme RPC'si
-- ---------------------------------------------------------------------------
create or replace function public.admin_delete_private_photo(
  p_photo_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_photo public.private_photos;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('private_photos.delete');

  if p_photo_id is null then
    raise exception 'private_photo_not_found';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select * into v_photo
  from public.private_photos
  where id = p_photo_id
  for update;

  if not found then
    raise exception 'private_photo_not_found';
  end if;
  if v_photo.status = 'removed' then
    raise exception 'photo_already_removed';
  end if;

  -- Orijinal R2 anahtarı ne denetim kaydına ne istemciye düşer.
  select to_jsonb(p) - 'original_key' into v_before
  from public.private_photos p
  where p.id = p_photo_id;

  update public.private_photos
     set status = 'removed',
         preview_url = '',
         removed_at = coalesce(removed_at, now()),
         removal_reason = v_reason,
         updated_at = now()
   where id = p_photo_id;

  -- Bildirimlerde kalmış önizleme görseli adresini temizle.
  update public.notifications
     set preview_url = null
   where entity_type = 'private_photo'
     and entity_id = p_photo_id;

  -- Bu ilana ait açık/incelemedeki şikâyetleri kapat (mevcut içerik kaldırma
  -- akışıyla aynı sonuç metni ve denetçi bilgisi).
  update public.reports
     set status = 'resolved',
         resolution = coalesce(resolution, 'İçerik kaldırıldı: ' || v_reason),
         handled_by = (select auth.uid()),
         resolved_at = coalesce(resolved_at, now())
   where content_type = 'private_photo'
     and content_id = p_photo_id
     and status in ('open', 'reviewing');

  select to_jsonb(p) - 'original_key' into v_after
  from public.private_photos p
  where p.id = p_photo_id;

  perform public.admin_log(
    'private_photo.delete',
    'private_photos',
    p_photo_id::text,
    v_before,
    v_after,
    v_reason
  );

  return v_after;
end;
$$;

comment on function public.admin_delete_private_photo(uuid, text) is
  'Özel fotoğraf ilanını kullanıcı erişimine kapatır (removed); gerekçe zorunlu, denetim kaydına yazılır.';

alter function public.admin_delete_private_photo(uuid, text) owner to postgres;
revoke all on function public.admin_delete_private_photo(uuid, text) from public, anon;
grant execute on function public.admin_delete_private_photo(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3) Silinen ilanı satıcı, alıcı ve diğer tüm kullanıcılardan gizleme
--    (canlı tanımların imza/ACL/grant değerleri korunarak)
-- ---------------------------------------------------------------------------
create or replace function public.private_photo_get(p_photo_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_photo public.private_photos;
  v_seller_active boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if public.feed_is_restricted(v_uid) then
    raise exception 'photo_not_found';
  end if;
  if p_photo_id is null then
    raise exception 'photo_not_found';
  end if;
  select * into v_photo from public.private_photos where id = p_photo_id;
  if not found then
    raise exception 'photo_not_found';
  end if;
  -- Silinen ilan herkese kapalıdır; satıcı ve alıcı da göremez.
  -- Yönetici incelemesi admin_* RPC'lerini kullanır.
  if v_photo.status = 'removed' then
    raise exception 'photo_not_found';
  end if;
  if v_photo.seller_id <> v_uid and v_photo.buyer_id is distinct from v_uid then
    if v_photo.status <> 'active' then
      raise exception 'photo_not_found';
    end if;
    -- Gizlenen ilan satıcı ve alıcı dışında kimseye açılmaz.
    if v_photo.feed_hidden then
      raise exception 'photo_not_found';
    end if;
    select exists (
      select 1 from public.profiles_private pp
      where pp.user_id = v_photo.seller_id and pp.status = 'active'
    ) into v_seller_active;
    if not coalesce(v_seller_active, false) then
      raise exception 'photo_not_found';
    end if;
    if public.feed_blocked(v_uid, v_photo.seller_id) then
      raise exception 'photo_not_found';
    end if;
  end if;
  return public.private_photo_item_json(p_photo_id, v_uid);
end;
$$;

alter function public.private_photo_get(uuid) owner to postgres;
revoke all on function public.private_photo_get(uuid) from public, anon;
grant execute on function public.private_photo_get(uuid) to authenticated, service_role;

create or replace function public.private_photo_my_collection()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_items jsonb;
begin
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'photo_id', pu.photo_id,
      'caption', ph.caption,
      'status', ph.status,
      'available', (ph.status = 'sold' and ph.original_key <> ''),
      'preview_url', nullif(ph.preview_url, ''),
      'price_paid', pu.price_coins,
      'purchased_at', pu.created_at,
      'seller_id', ph.seller_id,
      'seller', jsonb_build_object(
        'id', pr.id,
        'username', pr.username,
        'avatar_url', pr.avatar_url,
        'verified', coalesce(pr.identity_verified, false),
        'gender', pr.gender::text,
        'identity_gender', pr.identity_gender::text
      )
    )
    order by pu.created_at desc
  ), '[]'::jsonb)
  into v_items
  from public.private_photo_purchases pu
  join public.private_photos ph on ph.id = pu.photo_id
  join public.profiles pr on pr.id = ph.seller_id
  where pu.buyer_id = v_uid
    and ph.status <> 'removed';

  return jsonb_build_object('items', v_items);
end;
$$;

alter function public.private_photo_my_collection() owner to postgres;
revoke all on function public.private_photo_my_collection() from public, anon;
grant execute on function public.private_photo_my_collection() to authenticated, service_role;

create or replace function public.private_photo_my_sales()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_items jsonb;
  v_summary jsonb;
begin
  -- Silinen ilanlar satıcının listesinden de düşer; mali özet satırları
  -- (gerçekleşmiş satış gelirleri) korunur.
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', ph.id,
      'caption', ph.caption,
      'status', ph.status,
      'price_coins', ph.price_coins,
      'preview_url', nullif(ph.preview_url, ''),
      'created_at', ph.created_at,
      'sold_at', ph.sold_at,
      'removed_at', ph.removed_at,
      'seller_coins', case when pu.id is not null then pu.seller_coins else null end,
      'commission_coins', case when pu.id is not null then pu.commission_coins else null end,
      'buyer', case
        when pu.id is not null and bp.id is not null then jsonb_build_object(
          'id', bp.id,
          'username', bp.username,
          'avatar_url', bp.avatar_url
        )
        else null
      end
    )
    order by ph.created_at desc
  ), '[]'::jsonb)
  into v_items
  from public.private_photos ph
  left join public.private_photo_purchases pu on pu.photo_id = ph.id
  left join public.profiles bp on bp.id = pu.buyer_id
  where ph.seller_id = v_uid
    and ph.status <> 'removed';

  select jsonb_build_object(
    'active_count', count(*) filter (where ph.status = 'active'),
    'sold_count', count(*) filter (where ph.status = 'sold'),
    'withdrawn_count', count(*) filter (where ph.status = 'withdrawn'),
    'removed_count', 0,
    'total_gross_coins', coalesce(sum(pu.price_coins) filter (where pu.id is not null), 0),
    'total_seller_coins', coalesce(sum(pu.seller_coins) filter (where pu.id is not null), 0),
    'total_commission_coins', coalesce(sum(pu.commission_coins) filter (where pu.id is not null), 0),
    'pending_coins', 0,
    'available_coins', coalesce(sum(pu.seller_coins) filter (where pu.id is not null), 0)
  )
  into v_summary
  from public.private_photos ph
  left join public.private_photo_purchases pu on pu.photo_id = ph.id
  where ph.seller_id = v_uid;

  return jsonb_build_object('items', v_items, 'summary', v_summary);
end;
$$;

alter function public.private_photo_my_sales() owner to postgres;
revoke all on function public.private_photo_my_sales() from public, anon;
grant execute on function public.private_photo_my_sales() to authenticated, service_role;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270231000000', 'admin_private_photo_delete')
on conflict (version) do nothing;

commit;
