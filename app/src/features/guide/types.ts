/**
 * Kullanım talimatı ve komisyon tanıtım kartlarının sunucudan gelen canlı
 * verisi. `get_platform_guide()` RPC'sinin snake_case çıktısı burada
 * camelCase, eksiklere dayanıklı bir nesneye çevrilir.
 */
export interface GuidePackageTier {
  code: string;
  name: string;
  commissionMinor: number;
}

export interface GuideReferral {
  code: string | null;
  totalRewardMinor: number;
  purchaseRewardMinor: number;
  minPurchaseMinor: number;
  saleRewardMinor: number;
  minSaleMinor: number;
  rewardHoldHours: number;
  expirationDays: number | null;
}

export interface PlatformGuide {
  callCommissionBps: number;
  creatorShareBps: number;
  giftCommissionBps: number;
  giftRecipientBps: number;
  usdPerCoinMicros: number;
  minWithdrawalMinor: number | null;
  maxWithdrawalMinor: number | null;
  earningsHoldHours: number;
  payoutCadence: string;
  payoutWeekday: number | null;
  payoutBatchDay: number | null;
  nextPayoutDate: string | null;
  membershipDaysRequired: number;
  minCallPrice: number;
  maxCallPrice: number;
  welcomeCallEnabled: boolean;
  welcomeFreeMinutes: number;
  cryptoPayoutsEnabled: boolean;
  cryptoAssets: string[];
  cryptoNetworks: string[];
  referral: GuideReferral | null;
  packageCommissionTiers: GuidePackageTier[];
  introCardsVersion: number;
  introSeen: boolean;
  updatedAt: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asNumber(value: unknown, fallback = 0): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function asInt(value: unknown, fallback = 0): number {
  return Math.trunc(asNumber(value, fallback));
}

function asNullableInt(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.trunc(numeric) : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function normalizeTiers(value: unknown): GuidePackageTier[] {
  if (!Array.isArray(value)) return [];
  const tiers: GuidePackageTier[] = [];
  for (const entry of value) {
    const row = asRecord(entry);
    if (!row) continue;
    const code = asString(row.code).trim();
    const commissionMinor = asInt(row.commission_minor);
    if (!code || commissionMinor <= 0) continue;
    tiers.push({
      code,
      name: asString(row.name, code).trim() || code,
      commissionMinor,
    });
  }
  return tiers;
}

function normalizeReferral(value: unknown): GuideReferral | null {
  const row = asRecord(value);
  if (!row) return null;
  return {
    code: typeof row.code === 'string' ? row.code : null,
    totalRewardMinor: asInt(row.total_reward_minor),
    purchaseRewardMinor: asInt(row.purchase_reward_minor),
    minPurchaseMinor: asInt(row.min_purchase_minor),
    saleRewardMinor: asInt(row.sale_reward_minor),
    minSaleMinor: asInt(row.min_sale_minor),
    rewardHoldHours: asInt(row.reward_hold_hours),
    expirationDays: asNullableInt(row.expiration_days),
  };
}

export function normalizePlatformGuide(raw: unknown): PlatformGuide | null {
  const row = asRecord(raw);
  if (!row) return null;
  const callCommissionBps = Math.min(10000, Math.max(0, asInt(row.call_commission_bps)));
  const giftCommissionBps = Math.min(10000, Math.max(0, asInt(row.gift_commission_bps, 6000)));
  const minCallPrice = Math.max(1, asInt(row.min_call_price, 20));
  const maxCallPrice = Math.max(minCallPrice, asInt(row.max_call_price, 70));
  return {
    callCommissionBps,
    creatorShareBps: Math.max(
      0,
      asInt(row.creator_share_bps, Math.max(10000 - callCommissionBps, 0))
    ),
    giftCommissionBps,
    giftRecipientBps: Math.max(
      0,
      asInt(row.gift_recipient_bps, Math.max(10000 - giftCommissionBps, 0))
    ),
    usdPerCoinMicros: Math.max(0, asInt(row.usd_per_coin_micros)),
    minWithdrawalMinor: asNullableInt(row.min_withdrawal_minor),
    maxWithdrawalMinor: asNullableInt(row.max_withdrawal_minor),
    earningsHoldHours: Math.max(0, asInt(row.earnings_hold_hours)),
    payoutCadence: asString(row.payout_cadence, 'weekly')
      .trim()
      .toLowerCase() || 'weekly',
    payoutWeekday: asNullableInt(row.payout_weekday),
    payoutBatchDay: asNullableInt(row.payout_batch_day),
    nextPayoutDate: typeof row.next_payout_date === 'string' ? row.next_payout_date : null,
    membershipDaysRequired: Math.max(0, asInt(row.membership_days_required, 7)),
    minCallPrice,
    maxCallPrice,
    welcomeCallEnabled: row.welcome_call_enabled === true,
    welcomeFreeMinutes: Math.max(0, asInt(row.welcome_free_minutes)),
    cryptoPayoutsEnabled: row.crypto_payouts_enabled === true,
    cryptoAssets: asStringArray(row.crypto_assets),
    cryptoNetworks: asStringArray(row.crypto_networks),
    referral: normalizeReferral(row.referral),
    packageCommissionTiers: normalizeTiers(row.package_commission_tiers),
    introCardsVersion: Math.max(1, asInt(row.intro_cards_version, 1)),
    introSeen: row.intro_seen === true,
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : null,
  };
}

/** Sunucudaki yuvarlama (yarıya kadar yukarı) ile aynı sonucu verir. */
function halfUpDivide(value: number, divisor: number): number {
  return Math.floor((value + divisor / 2) / divisor);
}

export interface CallExample {
  priceCoins: number;
  grossMinor: number;
  commissionCoins: number;
  netCoins: number;
  commissionMinor: number;
  netMinor: number;
}

/**
 * Dakikalık fiyat örneği: arayanın ödediği coin, Sigo komisyonu ve yayıncıya
 * kalan coin/USD tutarı. Oranlar sunucudan gelen güncel değerlerdir.
 */
export function computeCallExample(guide: PlatformGuide, priceCoins: number): CallExample {
  const price = Math.max(1, Math.round(priceCoins));
  const commissionCoins = halfUpDivide(price * guide.callCommissionBps, 10000);
  const grossMinor = halfUpDivide(price * guide.usdPerCoinMicros, 10000);
  const commissionMinor = halfUpDivide(grossMinor * guide.callCommissionBps, 10000);
  return {
    priceCoins: price,
    grossMinor,
    commissionCoins,
    netCoins: Math.max(0, price - commissionCoins),
    commissionMinor,
    netMinor: Math.max(0, grossMinor - commissionMinor),
  };
}

export interface GiftExample {
  coins: number;
  grossMinor: number;
  recipientCoins: number;
  commissionMinor: number;
  netMinor: number;
}

/** Hediye örneği: alıcıya kalan coin ve USD karşılığı. */
export function computeGiftExample(
  guide: PlatformGuide,
  coins = 100
): GiftExample {
  const grossMinor = halfUpDivide(coins * guide.usdPerCoinMicros, 10000);
  const commissionMinor = halfUpDivide(grossMinor * guide.giftCommissionBps, 10000);
  return {
    coins,
    grossMinor,
    recipientCoins: halfUpDivide(coins * guide.giftRecipientBps, 10000),
    commissionMinor,
    netMinor: Math.max(0, grossMinor - commissionMinor),
  };
}
