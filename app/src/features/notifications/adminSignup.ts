import { dataBoolean, dataString } from './utils';

/** Yönetici kayıt bildirimlerinin güncelleme durumu. */
export type AdminSignupUpdateStatus = 'updated' | 'pending' | 'current';

export function isAdminSignupAlert(data: Record<string, unknown> | null | undefined): boolean {
  return dataString(data, 'source') === 'admin_alert' && dataString(data, 'event') === 'registered';
}

export function adminSignupUpdateStatus(
  data: Record<string, unknown> | null | undefined
): AdminSignupUpdateStatus | null {
  const status = dataString(data, 'update_status');
  if (status === 'updated' || status === 'pending' || status === 'current') return status;
  if (dataBoolean(data, 'update_resolved')) return 'updated';
  if (dataBoolean(data, 'update_required')) return 'pending';
  return null;
}

export function isAdminSignupUpdated(data: Record<string, unknown> | null | undefined): boolean {
  return isAdminSignupAlert(data) && adminSignupUpdateStatus(data) === 'updated';
}

export function isAdminSignupPending(data: Record<string, unknown> | null | undefined): boolean {
  return isAdminSignupAlert(data) && adminSignupUpdateStatus(data) === 'pending';
}
