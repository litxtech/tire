import { Platform } from 'react-native';
import { mediaApiFetch } from '@/services/apiClient';

export interface PaymentConfig {
  configured: boolean;
  provider: string | null;
  reason: string | null;
}

export type PaymentPlatform = 'ios' | 'android' | 'web';

export interface PurchaseStart {
  paymentId: string;
  status: 'pending' | 'requires_action';
  redirectUrl: string | null;
}

export function currentPaymentPlatform(): PaymentPlatform {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}

export function fetchPaymentConfig(): Promise<PaymentConfig> {
  return mediaApiFetch<PaymentConfig>('/payments/status');
}

/**
 * Ödeme sağlayıcısı bağlanana kadar Worker `payment_not_configured` döner.
 * İstemci hiçbir koşulda coin/bakiye eklemez; yalnızca sunucudaki ödeme kaydını başlatır.
 */
export function startCoinPurchase(packageId: string): Promise<PurchaseStart> {
  return mediaApiFetch<PurchaseStart>('/payments/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ packageId, platform: currentPaymentPlatform() }),
  });
}
