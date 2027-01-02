import type { TranslationKey } from '@/i18n';
import {
  CRYPTO_ASSETS,
  CRYPTO_ASSET_KEYS,
  CRYPTO_NETWORKS,
  CRYPTO_NETWORK_KEYS,
  CRYPTO_NETWORK_STANDARD,
  isCryptoAddressPlausible,
  normalizeCryptoAddress,
} from '@/features/earnings/crypto';
import type { CryptoAsset, CryptoNetwork } from '@/features/earnings/types';
import type { MyInfoRequest } from './api';

/**
 * Kripto ödeme adresi taleplerinin ortak yardımcıları. Talep kartı (kullanıcı
 * ekranı), ekran üstü bilgi kartı ve doğrulama aynı etiketleri kullansın.
 */

export function asCryptoAsset(value: string | null | undefined): CryptoAsset | null {
  if (!value) return null;
  const lower = value.toLowerCase();
  return (CRYPTO_ASSETS as string[]).includes(lower) ? (lower as CryptoAsset) : null;
}

export function asCryptoNetwork(value: string | null | undefined): CryptoNetwork | null {
  if (!value) return null;
  const lower = value.toLowerCase();
  return (CRYPTO_NETWORKS as string[]).includes(lower) ? (lower as CryptoNetwork) : null;
}

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

export interface CryptoRequestMeta {
  asset: CryptoAsset;
  network: CryptoNetwork;
  assetLabel: string;
  networkLabel: string;
  standard: string;
  /** "USDT · TRON (TRC-20)" gibi kısa künye. */
  headline: string;
  /** Klavyeden önce gösterilen ağ uyarısı. */
  hint: string;
}

export function cryptoRequestMeta(
  request: Pick<MyInfoRequest, 'kind' | 'crypto_asset' | 'crypto_network'>,
  t: Translate
): CryptoRequestMeta | null {
  if (request.kind !== 'crypto') return null;
  const asset = asCryptoAsset(request.crypto_asset);
  const network = asCryptoNetwork(request.crypto_network);
  if (!asset || !network) return null;
  const assetLabel = t(CRYPTO_ASSET_KEYS[asset]);
  const networkLabel = t(CRYPTO_NETWORK_KEYS[network]);
  const standard = CRYPTO_NETWORK_STANDARD[network];
  return {
    asset,
    network,
    assetLabel,
    networkLabel,
    standard,
    headline: `${assetLabel} · ${networkLabel} (${standard})`,
    hint: t('infoRequests.cryptoNetworkHint', {
      asset: assetLabel,
      network: networkLabel,
      standard,
    }),
  };
}

/** Kullanıcının yapıştırdığı adresi gönderimden önce güvenli biçime indirger. */
export function normalizeCryptoAnswer(raw: string): string {
  return normalizeCryptoAddress(raw);
}

/** Sunucudaki kuralın aynısı; yalnız istemcide erken uyarı için. */
export function isCryptoAnswerPlausible(
  asset: CryptoAsset | null,
  network: CryptoNetwork | null,
  address: string
): boolean {
  return isCryptoAddressPlausible(asset, network, address);
}
