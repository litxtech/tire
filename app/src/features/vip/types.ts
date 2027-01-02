export type VipStatus =
  | 'none'
  | 'trialing'
  | 'active'
  | 'grace_period'
  | 'billing_retry'
  | 'cancelled'
  | 'expired'
  | 'refunded'
  | 'revoked';

export type VipBillingPeriod = 'month' | 'year';
export type VipPlatform = 'apple' | 'google' | 'web';
export type VipTheme = 'gold' | 'midnight' | 'neon' | 'rose';
export type VipLevel = 'member' | 'silver' | 'gold' | 'elite';

export interface VipPrice {
  countryCode: string;
  currency: string;
  priceMinor: number;
}

export interface VipProduct {
  code: string;
  displayName: string;
  billingPeriod: VipBillingPeriod;
  appleProductId: string | null;
  googleProductId: string | null;
  webProductId: string | null;
  sortOrder: number;
  prices: VipPrice[];
}

export interface VipSubscription {
  id: string;
  productCode: string;
  productName: string;
  billingPeriod: VipBillingPeriod;
  platform: VipPlatform;
  status: VipStatus;
  startedAt: string;
  expiresAt: string;
  graceUntil: string | null;
  autoRenew: boolean;
  cancelledAt: string | null;
  priceMinor: number | null;
  currency: string | null;
  countryCode: string | null;
}

export interface VipEvent {
  eventType: string;
  createdAt: string;
  productCode: string | null;
  platform: VipPlatform | null;
}

export interface VipStatusSnapshot {
  isVip: boolean;
  status: VipStatus;
  serverNow: string;
  profileTheme: VipTheme | null;
  coverUrl: string | null;
  graceUntil: string | null;
  memberSince: string | null;
  memberMonths: number;
  memberLevel: VipLevel | null;
  subscription: VipSubscription | null;
  entitlements: string[];
  products: VipProduct[];
  history: VipEvent[];
}

export interface VipFlags {
  isVip: boolean;
  showBadge: boolean;
  profileTheme: VipTheme | null;
  coverUrl: string | null;
}

export interface VipTenure {
  memberSince: string | null;
  memberMonths: number;
  memberLevel: VipLevel | null;
}

export interface VipVerifyResult {
  ok: boolean;
  isVip: boolean;
  event: string | null;
  subscription: Record<string, unknown> | null;
}

export interface AdminVipOverview {
  total: number;
  active: number;
  trialing: number;
  grace: number;
  billingRetry: number;
  cancelled: number;
  expired: number;
  refundedRevoked: number;
  monthlyActive: number;
  yearlyActive: number;
  new7d: number;
  new30d: number;
  churn30d: number;
  byPlatform: { platform: string; count: number }[];
  byCountry: { countryCode: string; count: number }[];
  revenueByCurrency: { currency: string; activeCount: number; mrrMinor: number }[];
}

export interface AdminVipSubscriptionRow {
  id: string;
  userId: string;
  username: string | null;
  publicId: string | null;
  avatarUrl: string | null;
  profileCountry: string | null;
  status: VipStatus;
  platform: VipPlatform;
  environment: string | null;
  productCode: string;
  productName: string;
  billingPeriod: VipBillingPeriod;
  startedAt: string;
  expiresAt: string;
  graceUntil: string | null;
  autoRenew: boolean;
  cancelledAt: string | null;
  priceMinor: number | null;
  currency: string | null;
  countryCode: string | null;
  lastVerifiedAt: string | null;
  createdAt: string;
  storeTransactionId: string | null;
  originalTransactionId: string | null;
}

export interface AdminVipSubscriptionPage {
  total: number;
  limit: number;
  offset: number;
  rows: AdminVipSubscriptionRow[];
}

export interface AdminVipPrice {
  id: string;
  countryCode: string;
  currency: string;
  priceMinor: number;
  isActive: boolean;
  updatedAt: string;
}

export interface AdminVipProduct {
  id: string;
  code: string;
  displayName: string;
  billingPeriod: VipBillingPeriod;
  appleProductId: string | null;
  googleProductId: string | null;
  webProductId: string | null;
  isActive: boolean;
  sortOrder: number;
  prices: AdminVipPrice[];
}

export interface AdminVipEntitlement {
  code: string;
  displayName: string;
  description: string | null;
  isEnabled: boolean;
  configuration: Record<string, unknown> | null;
  updatedAt: string | null;
}

export interface AdminVipSettings {
  id: number;
  visibilityEnabled: boolean;
  visibilityBoostPercent: number;
  expiryReminderDays: number;
  updatedAt: string | null;
}

export interface AdminVipReport {
  days: number;
  eventsByType: Record<string, number>;
  revenueByCurrency: { currency: string; grossMinor: number; transactions: number }[];
  byCountry: { countryCode: string; count: number }[];
  daily: { day: string; started: number; renewed: number; expired: number; refunded: number }[];
}
