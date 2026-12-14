import type { TranslationKey } from '@/i18n';
import type { GiftCollection, GiftDefinition, GiftId, GiftRarity } from './types';

export const GIFT_COLLECTIONS: GiftCollection[] = [
  'love',
  'nature',
  'legendary',
  'luxury',
  'tech',
  'special',
];

export const GIFT_COLLECTION_KEYS: Record<GiftCollection, TranslationKey> = {
  love: 'gifts.collection.love',
  nature: 'gifts.collection.nature',
  legendary: 'gifts.collection.legendary',
  luxury: 'gifts.collection.luxury',
  tech: 'gifts.collection.tech',
  special: 'gifts.collection.special',
};

export const GIFT_RARITY_KEYS: Record<GiftRarity, TranslationKey> = {
  mini: 'gifts.rarity.mini',
  premium: 'gifts.rarity.premium',
  legendary: 'gifts.rarity.legendary',
};

export const GIFT_RARITY_COLORS: Record<GiftRarity, { main: string; soft: string }> = {
  mini: { main: '#59E3FF', soft: 'rgba(89,227,255,0.16)' },
  premium: { main: '#C77DFF', soft: 'rgba(199,125,255,0.18)' },
  legendary: { main: '#FFC94A', soft: 'rgba(255,201,74,0.18)' },
};

/** Katalog sunucudaki 18 kayıtla birebir aynıdır; fiyat yalnızca önizlemedir. */
export const GIFTS: GiftDefinition[] = [
  { id: 'ruby_rose', collection: 'love', rarity: 'mini', coinPrice: 40, durationMs: 2000, assetKey: 'sigo_gift_ruby_rose' },
  { id: 'love_capsule', collection: 'love', rarity: 'mini', coinPrice: 90, durationMs: 2400, assetKey: 'sigo_gift_love_capsule' },
  { id: 'star_rain', collection: 'nature', rarity: 'premium', coinPrice: 120, durationMs: 3500, assetKey: 'sigo_gift_star_rain' },
  { id: 'moonlight', collection: 'nature', rarity: 'premium', coinPrice: 120, durationMs: 4000, assetKey: 'sigo_gift_moonlight' },
  { id: 'love_balloon', collection: 'love', rarity: 'premium', coinPrice: 160, durationMs: 4000, assetKey: 'sigo_gift_love_balloon' },
  { id: 'heart_storm', collection: 'love', rarity: 'legendary', coinPrice: 320, durationMs: 5000, assetKey: 'sigo_gift_heart_storm' },
  { id: 'aurora', collection: 'nature', rarity: 'premium', coinPrice: 500, durationMs: 4500, assetKey: 'sigo_gift_aurora' },
  { id: 'ocean_yacht', collection: 'tech', rarity: 'premium', coinPrice: 600, durationMs: 4000, assetKey: 'sigo_gift_ocean_yacht' },
  { id: 'mermaid', collection: 'nature', rarity: 'premium', coinPrice: 700, durationMs: 4500, assetKey: 'sigo_gift_mermaid' },
  { id: 'dragon_flame', collection: 'legendary', rarity: 'legendary', coinPrice: 750, durationMs: 5000, assetKey: 'sigo_gift_dragon_flame' },
  { id: 'golden_lion', collection: 'luxury', rarity: 'legendary', coinPrice: 900, durationMs: 4500, assetKey: 'sigo_gift_golden_lion' },
  { id: 'royal_throne', collection: 'luxury', rarity: 'legendary', coinPrice: 1200, durationMs: 5000, assetKey: 'sigo_gift_royal_throne' },
  { id: 'sigo_jet', collection: 'tech', rarity: 'legendary', coinPrice: 1450, durationMs: 4500, assetKey: 'sigo_gift_sigo_jet' },
  { id: 'legendary_meteor', collection: 'legendary', rarity: 'legendary', coinPrice: 1600, durationMs: 5000, assetKey: 'sigo_gift_legendary_meteor' },
  { id: 'diamond_fall', collection: 'luxury', rarity: 'legendary', coinPrice: 2000, durationMs: 5000, assetKey: 'sigo_gift_diamond_fall' },
  { id: 'galaxy_portal', collection: 'legendary', rarity: 'legendary', coinPrice: 3200, durationMs: 6000, assetKey: 'sigo_gift_galaxy_portal' },
  { id: 'infinity_ring', collection: 'special', rarity: 'legendary', coinPrice: 3500, durationMs: 5500, assetKey: 'sigo_gift_infinity_ring' },
  { id: 'imperial_car', collection: 'special', rarity: 'legendary', coinPrice: 5000, durationMs: 5500, assetKey: 'sigo_gift_imperial_car' },
];

export const GIFT_BY_ID: Record<string, GiftDefinition> = Object.fromEntries(
  GIFTS.map((gift) => [gift.id, gift])
);

export const GIFT_IMAGES: Record<GiftId, number> = {
  ruby_rose: require('../../../assets/gifts/sigo_gift_ruby_rose.webp'),
  love_capsule: require('../../../assets/gifts/sigo_gift_love_capsule.webp'),
  star_rain: require('../../../assets/gifts/sigo_gift_star_rain.webp'),
  moonlight: require('../../../assets/gifts/sigo_gift_moonlight.webp'),
  love_balloon: require('../../../assets/gifts/sigo_gift_love_balloon.webp'),
  heart_storm: require('../../../assets/gifts/sigo_gift_heart_storm.webp'),
  aurora: require('../../../assets/gifts/sigo_gift_aurora.webp'),
  ocean_yacht: require('../../../assets/gifts/sigo_gift_ocean_yacht.webp'),
  mermaid: require('../../../assets/gifts/sigo_gift_mermaid.webp'),
  dragon_flame: require('../../../assets/gifts/sigo_gift_dragon_flame.webp'),
  golden_lion: require('../../../assets/gifts/sigo_gift_golden_lion.webp'),
  royal_throne: require('../../../assets/gifts/sigo_gift_royal_throne.webp'),
  sigo_jet: require('../../../assets/gifts/sigo_gift_sigo_jet.webp'),
  legendary_meteor: require('../../../assets/gifts/sigo_gift_legendary_meteor.webp'),
  diamond_fall: require('../../../assets/gifts/sigo_gift_diamond_fall.webp'),
  galaxy_portal: require('../../../assets/gifts/sigo_gift_galaxy_portal.webp'),
  infinity_ring: require('../../../assets/gifts/sigo_gift_infinity_ring.webp'),
  imperial_car: require('../../../assets/gifts/sigo_gift_imperial_car.webp'),
};

export const GIFT_NAME_KEYS: Record<GiftId, TranslationKey> = {
  heart_storm: 'gifts.name.heartStorm',
  ruby_rose: 'gifts.name.rubyRose',
  love_capsule: 'gifts.name.loveCapsule',
  love_balloon: 'gifts.name.loveBalloon',
  star_rain: 'gifts.name.starRain',
  moonlight: 'gifts.name.moonlight',
  aurora: 'gifts.name.aurora',
  mermaid: 'gifts.name.mermaid',
  dragon_flame: 'gifts.name.dragonFlame',
  legendary_meteor: 'gifts.name.legendaryMeteor',
  galaxy_portal: 'gifts.name.galaxyPortal',
  golden_lion: 'gifts.name.goldenLion',
  royal_throne: 'gifts.name.royalThrone',
  diamond_fall: 'gifts.name.diamondFall',
  sigo_jet: 'gifts.name.sigoJet',
  ocean_yacht: 'gifts.name.oceanYacht',
  infinity_ring: 'gifts.name.infinityRing',
  imperial_car: 'gifts.name.imperialCar',
};

export function giftImage(giftId: string): number | null {
  const definition = GIFT_BY_ID[giftId];
  return definition ? GIFT_IMAGES[definition.id] : null;
}
