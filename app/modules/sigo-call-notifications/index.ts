import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

type SigoCallNotificationsNative = {
  getRingingCallId(): Promise<string | null>;
  dismissRingingCall(callId: string | null): Promise<boolean>;
};

/**
 * Yerel modül yalnızca Android yapımında linkedir. iOS, web veya eski bir
 * derlemede `null` döner; çağıran taraf "native zil yok" kabul eder.
 */
function native(): SigoCallNotificationsNative | null {
  if (Platform.OS !== 'android') return null;
  try {
    return requireOptionalNativeModule<SigoCallNotificationsNative>('SigoCallNotifications');
  } catch {
    return null;
  }
}

/** Android yapısında native çağrı bildirimi köprüsü linked mi? */
export function isNativeCallNotificationsAvailable(): boolean {
  return native() !== null;
}

/**
 * Android native tam ekran bildirimi bir çağrı için zil çalıyorsa o çağrının
 * kimliğini döner. JS zili bu durumda ikinci kez çalmaz.
 */
export async function getNativeRingingCallId(): Promise<string | null> {
  const module = native();
  if (!module) return null;
  try {
    const callId = await module.getRingingCallId();
    return typeof callId === 'string' && callId.length > 0 ? callId : null;
  } catch {
    return null;
  }
}

/**
 * Native zil bildirimini (ve sesini) hemen kapatır. `callId` verilirse yalnızca
 * o çağrıya ait bildirim kapatılır.
 */
export async function dismissNativeRingingCall(
  callId?: string | null
): Promise<boolean> {
  const module = native();
  if (!module) return false;
  try {
    return await module.dismissRingingCall(callId ?? null);
  } catch {
    return false;
  }
}
