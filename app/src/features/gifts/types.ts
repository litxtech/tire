export type GiftRarity = 'mini' | 'premium' | 'legendary';
export type GiftCollection = 'love' | 'nature' | 'legendary' | 'luxury' | 'tech' | 'special';

export type GiftId =
  | 'heart_storm'
  | 'ruby_rose'
  | 'love_capsule'
  | 'love_balloon'
  | 'star_rain'
  | 'moonlight'
  | 'aurora'
  | 'mermaid'
  | 'dragon_flame'
  | 'legendary_meteor'
  | 'galaxy_portal'
  | 'golden_lion'
  | 'royal_throne'
  | 'diamond_fall'
  | 'sigo_jet'
  | 'ocean_yacht'
  | 'infinity_ring'
  | 'imperial_car';

export interface GiftDefinition {
  id: GiftId;
  collection: GiftCollection;
  rarity: GiftRarity;
  coinPrice: number;
  durationMs: number;
  assetKey: string;
}

/**
 * Görsel katmanın ihtiyaç duyduğu ortak hediye gövdesi. Aynı yapı hem çağrı
 * hem gönderi hediyelerinde kullanılır; çağrıya özgü alanlar alt tipte eklenir.
 */
export interface GiftDisplayEvent {
  eventId: string;
  giftId: string;
  giftNameTr: string;
  giftNameEn: string;
  senderId: string;
  senderDisplayName: string;
  recipientId: string;
  recipientDisplayName: string;
  quantity: number;
  unitPrice: number;
  totalCoins: number;
  rarity: GiftRarity;
  durationMs: number;
  createdAt: string;
  serverSequence: number;
}

/** Sunucunun döndürdüğü doğrulanmış ve LiveKit üzerinden yayınlanan olay. */
export interface CallGiftEvent extends GiftDisplayEvent {
  giftAssetKey: string;
  callId: string;
  roomId: string;
}

/** Gönderi hediyesinin sunucu makbuzu; çağrı/oda alanı yoktur. */
export interface PostGiftEvent extends GiftDisplayEvent {
  giftAssetKey: string;
  postId: string;
}

/** Profil hediyesinin sunucu makbuzu; çağrı veya gönderi hedefi yoktur. */
export interface ProfileGiftEvent extends GiftDisplayEvent {
  giftAssetKey: string;
}
