import { installedVersion } from '@/features/appUpdate/config';

/**
 * Mağaza/ödeme doğrulama isteğine eklenecek kurulu uygulama sürümü.
 * Sürüm okunamazsa alan hiç gönderilmez; sunucu eski kayıtlarda oturum/cihaz
 * bilgisinden sürümü çözmeyi dener.
 */
export function purchaseAppVersion(): string | undefined {
  const version = installedVersion();
  return version && version !== '0.0.0' ? version : undefined;
}
