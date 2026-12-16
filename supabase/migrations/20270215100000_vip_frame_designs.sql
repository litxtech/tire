begin;

-- VIP avatar çerçeveleri: referans tasarımlardan seçilen dört yeni görsel.
-- Kodlar korunur (sahiplik/atama kayıtları bozulmasın diye); tasarım ve
-- görünen adlar yeni VIP serisine geçirilir.
update public.avatar_frames
set
  design = 'vip_empire',
  name = '{"tr":"VIP İmparatorluk","en":"VIP Empire"}'::jsonb,
  description = '{"tr":"SIGO VIP üyelerine özel taç ve altın kanatlı imparatorluk çerçevesi.","en":"Imperial crown and golden wings frame exclusive to SIGO VIP members."}'::jsonb,
  rarity = 'legendary',
  collection = 'vip',
  vip_only = true,
  is_active = true,
  sort_order = 210
where code = 'vip_gold_ring';

update public.avatar_frames
set
  design = 'vip_inferno',
  name = '{"tr":"VIP Alev","en":"VIP Inferno"}'::jsonb,
  description = '{"tr":"SIGO VIP üyelerine özel alev kristali ve elmas çerçevesi.","en":"Flame crystal and diamond frame exclusive to SIGO VIP members."}'::jsonb,
  rarity = 'legendary',
  collection = 'vip',
  vip_only = true,
  is_active = true,
  sort_order = 211
where code = 'vip_neon_ring';

update public.avatar_frames
set
  design = 'vip_eclipse',
  name = '{"tr":"VIP Tutulma","en":"VIP Eclipse"}'::jsonb,
  description = '{"tr":"SIGO VIP üyelerine özel altın tutulma halkası çerçevesi.","en":"Golden eclipse ring frame exclusive to SIGO VIP members."}'::jsonb,
  rarity = 'legendary',
  collection = 'vip',
  vip_only = true,
  is_active = true,
  sort_order = 212
where code = 'vip_diamond_ring';

update public.avatar_frames
set
  design = 'vip_emerald',
  name = '{"tr":"VIP Zümrüt","en":"VIP Emerald"}'::jsonb,
  description = '{"tr":"SIGO VIP üyelerine özel zümrüt ve altın yaprak çerçevesi.","en":"Emerald and golden leaves frame exclusive to SIGO VIP members."}'::jsonb,
  rarity = 'mythic',
  collection = 'vip',
  vip_only = true,
  is_active = true,
  sort_order = 213
where code = 'vip_premium_ring';

commit;
