import { mediaApiFetch } from '@/services/apiClient';
import { purchaseAppVersion } from './purchaseAppVersion';

export interface PlayPurchaseVerification {
  ok: boolean;
  packageId: string;
  coins: number;
  paymentId: string;
}

/**
 * Google Play satın alma jetonunu Worker üzerinde doğrular.
 * Worker, jetonu Google Play Developer API ile kontrol eder, ödeme kaydını
 * oluşturur ve coinleri tek seferlik (idempotent) olarak ekler.
 * Sağlayıcı yapılandırılmadıysa 503 döner; istemci asla kendi başına coin eklemez.
 */
export function verifyPlayPurchase(
  productId: string,
  purchaseToken: string,
  callId?: string | null,
  campaignCode?: string | null
): Promise<PlayPurchaseVerification> {
  const appVersion = purchaseAppVersion();
  return mediaApiFetch<PlayPurchaseVerification>('/payments/play/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      productId,
      purchaseToken,
      ...(callId ? { callId } : {}),
      ...(campaignCode ? { campaignCode } : {}),
      ...(appVersion ? { appVersion } : {}),
    }),
  });
}
