import type { TranslationKey } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import type { GuidePackageTier, PlatformGuide } from './types';

const PACKAGE_NAME_KEYS: Record<string, TranslationKey> = {
  mini: 'wallet.package.mini',
  starter: 'wallet.package.starter',
  standard: 'wallet.package.standard',
  popular: 'wallet.package.popular',
  premium: 'wallet.package.premium',
  vip: 'wallet.package.vip',
};

/** Coin paketinin yerelleştirilmiş adı; bilinmeyen kodda sunucudaki ad kullanılır. */
export function guidePackageName(
  t: (key: TranslationKey) => string,
  tier: GuidePackageTier
): string {
  const key = PACKAGE_NAME_KEYS[tier.code];
  return key ? t(key) : tier.name;
}

/** Baz puanı (10000 = %100) seçili dilin yüzde biçimiyle gösterir. */
export function formatPercentBps(bps: number, locale: string): string {
  const ratio = Number.isFinite(bps) ? bps / 10000 : 0;
  return formatNumberValue(ratio, locale, { style: 'percent', maximumFractionDigits: 2 });
}

/** 1 coinin USD değerini (micros: 1 USD = 1.000.000) kısa para birimi olarak gösterir. */
export function formatCoinValue(micros: number, locale: string): string {
  const dollars = Number.isFinite(micros) ? micros / 1_000_000 : 0;
  return formatNumberValue(dollars, locale, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

export function cadenceKey(cadence: string): TranslationKey {
  if (cadence === 'monthly') return 'guide.cadence.monthly';
  if (cadence === 'weekly') return 'guide.cadence.weekly';
  return 'guide.cadence.custom';
}

const CRYPTO_NETWORK_LABELS: Record<string, string> = {
  tron: 'TRON',
  ethereum: 'Ethereum',
  polygon: 'Polygon',
  bitcoin: 'Bitcoin',
  bsc: 'BNB Chain',
  solana: 'Solana',
};

export function cryptoNetworkLabel(network: string): string {
  return CRYPTO_NETWORK_LABELS[network.toLowerCase()] ?? network.toUpperCase();
}

export function cryptoAssetLabel(asset: string): string {
  return asset.toUpperCase();
}

/** `next_payout_date` (YYYY-MM-DD) değerini gün ortası ISO zamanına çevirir. */
export function payoutDateIso(guide: PlatformGuide): string | null {
  return guide.nextPayoutDate ? `${guide.nextPayoutDate}T12:00:00Z` : null;
}
