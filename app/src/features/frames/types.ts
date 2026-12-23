export type FrameRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type FrameSource = 'level' | 'purchase' | 'free' | 'grant' | 'campaign' | 'vip';

export type LocalizedText = Record<string, string | undefined>;

export interface AvatarFrameInfo {
  id: string;
  code: string;
  name: LocalizedText;
  description: LocalizedText;
  design: string;
  imageUrl: string | null;
  rarity: FrameRarity;
  collection: string | null;
  /** Yalnızca VIP üyeler kullanabilir (sunucu doğrulamalı). */
  vipOnly: boolean;
  priceCoins: number | null;
  levelCode: string | null;
  sortOrder: number;
  owned: boolean;
  source: FrameSource | null;
  grantedAt: string | null;
}

export interface AvatarLevel {
  code: string;
  name: LocalizedText;
  sortOrder: number;
  minTotalCoins: number;
}

/** Sunucudan gelen seviye rozeti; toplam coin bilgisi içermez. */
export interface ProfileLevelRef {
  code: string;
  name: LocalizedText;
  minTotalCoins: number;
  sortOrder: number;
}

export interface ProfileLevelInfo {
  level: ProfileLevelRef | null;
  nextLevel: ProfileLevelRef | null;
  isMaxLevel: boolean;
  /** Seviye hesabına esas toplam yüklenen coin; henüz seviyesi olmayanlarda ilerleme için. */
  totalPurchasedCoins: number;
}

export interface AvatarFrameStore {
  frames: AvatarFrameInfo[];
  levels: AvatarLevel[];
  equippedFrameId: string | null;
  totalPurchasedCoins: number;
}

/** Diğer kullanıcıların taktığı çerçeve (liste/sohbet/arama rozetleri için). */
export interface EquippedFrameRef {
  id: string;
  design: string;
  imageUrl: string | null;
}

export type FrameCategory = 'all' | 'owned' | 'locked' | 'level' | 'purchasable' | 'collections' | 'vip';

export type PurchaseResult = {
  frameId: string;
  pricePaid: number;
  purchasedBalance: number;
  bonusBalance: number;
  totalBalance: number;
};
