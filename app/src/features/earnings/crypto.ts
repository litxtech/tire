import { Platform } from 'react-native';
import type { TranslationKey } from '@/i18n';
import type { CryptoAsset, CryptoNetwork } from './types';

/**
 * Kripto varış seçenekleri. Liste amaçları sunucudaki allowlist'i
 * (finance_settings.crypto_assets / crypto_networks) taklit eder; yetkili
 * karar her zaman sunucudur — burada yumuşatma sadece gereksiz turu önler.
 */
export const CRYPTO_ASSETS: CryptoAsset[] = ['usdt', 'usdc'];
export const CRYPTO_NETWORKS: CryptoNetwork[] = ['tron', 'ethereum', 'polygon'];

export const CRYPTO_ASSET_KEYS: Record<CryptoAsset, TranslationKey> = {
  usdt: 'earnings.methods.asset.usdt',
  usdc: 'earnings.methods.asset.usdc',
};

export const CRYPTO_NETWORK_KEYS: Record<CryptoNetwork, TranslationKey> = {
  tron: 'earnings.methods.network.tron',
  ethereum: 'earnings.methods.network.ethereum',
  polygon: 'earnings.methods.network.polygon',
};

/** Ağ etiketlerinin teknik karşılığı; kullanıcı yanlış zinciri karıştırmasın. */
export const CRYPTO_NETWORK_STANDARD: Record<CryptoNetwork, string> = {
  tron: 'TRC-20',
  ethereum: 'ERC-20',
  polygon: 'PoS',
};

const TRON_RE = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
const EVM_RE = /^0x[0-9a-fA-F]{40}$/;
/** Sunucudaki boş/yakılmış adres listesiyle aynı; yazık olmasın diye erken uyarı. */
const TRON_NULL = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
const EVM_ZERO = '0x0000000000000000000000000000000000000000';
const EVM_BURN = '0x000000000000000000000000000000000000dead';

/**
 * Adres biçimini istemcide ön kontrol eder. Sunucu aynı kuralı yeniden
 * doğrular; burada amaç, göndermeden önce hatalı bir adresi yakalamak.
 */
export function isCryptoAddressPlausible(
  asset: CryptoAsset | null,
  network: CryptoNetwork | null,
  address: string
): boolean {
  if (!asset || !network) return false;
  const value = address.trim();
  if (network === 'tron') {
    return TRON_RE.test(value) && value !== TRON_NULL;
  }
  if (!EVM_RE.test(value) || value.toLowerCase() === EVM_ZERO) return false;
  return value.toLowerCase() !== EVM_BURN;
}

/** Kullanıcıdan gelen adresi güvenli forma indirger (boşluk/sekme temizliği). */
export function normalizeCryptoAddress(address: string): string {
  return address.replace(/\s+/g, '');
}

/**
 * Sunucudaki cihaz kapısı ('ios' / 'android') için istemci etiketi.
 * Mağaza derlemesi dışında (web, masaüstü) boş döner ve kapı devreye girmez.
 */
export function cryptoClientPlatform(): string {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return '';
}

/** Operatör ekranlarında ağın insan okunur standardı (TRC-20, ERC-20, Polygon). */
export function cryptoNetworkLabel(network: string | null | undefined): string {
  if (network === 'ethereum') return 'ERC-20';
  if (network === 'polygon') return 'Polygon';
  if (network === 'tron') return 'TRC-20';
  return '';
}

/** Adresin son 6 karakteri — doğrulama alanının beklediği kısa biçim. */
export function cryptoAddressTail(address: string): string {
  return normalizeCryptoAddress(address).slice(-6);
}
