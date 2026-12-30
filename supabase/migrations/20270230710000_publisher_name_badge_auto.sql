-- ---------------------------------------------------------------------------
-- Yayıncı unvanı otomatik ad rozeti.
--
-- İstek (2026-12-26): "kullanıcı onay aldığında yayıncı unvanı alacak otomatik
-- ayrıca admin unvanlar tikler bölümünde de görünecek; yayıncı modern kart
-- olacak, rengi güzel olacak, renkleri ismi vs değişebilirim."
--
-- Tasarım:
--   • `name_badges` tablosuna `publisher` kodlu bir unvan rozeti eklenir
--     (degrade mor→fuşya, video kamera ikonu, "Yayıncı" / "Publisher").
--   • Bu rozet "Unvan ve Tikler" yönetim ekranında normal bir rozet kartı
--     olarak listelenir; adı, açıklaması, tasarımı, ikonu ve renkleri oradan
--     düzenlenebilir.
--   • Onaylı yayıncıya otomatik atanır: `sync_profile_publisher_title`
--     tetikleyicisi `profiles.is_publisher` ile birlikte `user_name_badges`
--     kaydını da ekler/çıkarır. Yayıncılık sonlandırılırsa rozet kaldırılır.
--   • Uygulama rozeti mevcut `get_name_badges` akışından okur; böylece profil,
--     akış, sohbet, listeler ve önizleme kartı dahil isim görünen her yerde
--     otomatik görünür.
-- ---------------------------------------------------------------------------

-- 1) Varsayılan yayıncı rozeti (yönetimden düzenlenebilir; mevcutsa ezilmez).
insert into public.name_badges (
  code, kind, label, description, design, icon,
  color, color_secondary, text_color,
  placement_profile, placement_feed, placement_list, tick_order,
  sort_order, is_active
)
values (
  'publisher',
  'title',
  jsonb_build_object('tr', 'Yayıncı', 'en', 'Publisher'),
  jsonb_build_object(
    'tr', 'Sigo yayıncılığı başvurusu onaylanmış içerik üreticisi.',
    'en', 'Approved Sigo publisher.'
  ),
  'gradient',
  'videocam',
  '#8B5CF6',
  '#DB2777',
  '#FFFFFF',
  'after', 'after', 'after', 'after',
  1,
  true
)
on conflict (code) do nothing;

-- 2) Yayıncı unvanı senkronu: profil bayrağı + otomatik rozet ataması.
create or replace function public.sync_profile_publisher_title()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := new.user_id;
  v_approved boolean;
  v_badge_id uuid;
begin
  select exists (
    select 1
      from public.publisher_applications pa
     where pa.user_id = v_uid
       and pa.status = 'approved'
  ) into v_approved;

  update public.profiles p
     set is_publisher = coalesce(v_approved, false)
   where p.id = v_uid
     and p.is_publisher is distinct from coalesce(v_approved, false);

  select b.id into v_badge_id
    from public.name_badges b
   where b.code = 'publisher'
   limit 1;

  if v_badge_id is not null then
    if coalesce(v_approved, false) then
      insert into public.user_name_badges (user_id, badge_id, assigned_by, assigned_at)
      values (v_uid, v_badge_id, null, now())
      on conflict (user_id, badge_id) do nothing;
    else
      delete from public.user_name_badges ub
       where ub.user_id = v_uid
         and ub.badge_id = v_badge_id;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.sync_profile_publisher_title() from public, anon, authenticated;

-- 3) Mevcut kayıtları hizala (onaylılara rozet, diğerlerinden kaldır).
insert into public.user_name_badges (user_id, badge_id, assigned_by, assigned_at)
select p.id, b.id, null, now()
  from public.profiles p
  join public.name_badges b on b.code = 'publisher'
 where p.is_publisher
on conflict (user_id, badge_id) do nothing;

delete from public.user_name_badges ub
 using public.name_badges b, public.profiles p
 where ub.badge_id = b.id
   and b.code = 'publisher'
   and ub.user_id = p.id
   and not p.is_publisher;
