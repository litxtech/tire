import { Platform } from 'react-native';
import { registerPushDevice, unregisterPushDevice } from '@/features/wealth/api';

// expo-device/expo-notifications are loaded lazily so an older native build that
// lacks them can still boot; push simply stays unavailable there.
type PushRuntime = {
  Device: typeof import('expo-device');
  Notifications: typeof import('expo-notifications');
};

let runtimePromise: Promise<PushRuntime | null> | null = null;
let currentToken: string | null = null;

function loadRuntime(): Promise<PushRuntime | null> {
  if (!runtimePromise) {
    runtimePromise = Promise.all([import('expo-device'), import('expo-notifications')])
      .then(([Device, Notifications]) => ({ Device, Notifications }))
      .catch(() => null);
  }
  return runtimePromise;
}

export async function configureNotificationHandler(): Promise<void> {
  const runtime = await loadRuntime();
  if (!runtime) return;
  runtime.Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      // Gelen arama push'u ön planda uygulama içi zil sesiyle çalınır;
      // sistem bildirimi ayrıca ses çalarsa iki ses üst üste biner.
      const data = notification.request.content.data;
      const isIncomingCall =
        data && typeof data === 'object' && (data as Record<string, unknown>).type === 'incoming_call';
      return {
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: !isIncomingCall,
        // Sunucu badge sayısını gönderir; ön planda da uygulama ikonu güncellenir.
        shouldSetBadge: true,
      };
    },
  });
}

/**
 * Uygulama ikonundaki rozeti okunmamış bildirim sayısıyla eşitler.
 * Eski derlemelerde expo-notifications yoksa sessizce yok sayılır.
 */
export async function syncBadgeCount(count: number): Promise<void> {
  const runtime = await loadRuntime();
  if (!runtime) return;
  await runtime.Notifications.setBadgeCountAsync(Math.max(0, Math.trunc(count))).catch(
    () => undefined
  );
}

async function ensureAndroidChannel(runtime: PushRuntime): Promise<void> {
  if (Platform.OS !== 'android') return;
  await runtime.Notifications.setNotificationChannelAsync('default', {
    name: 'Sigo',
    importance: runtime.Notifications.AndroidImportance.HIGH,
    // Kanal sesi belirtilmezse sistem varsayılan bildirim sesi kullanılır.
    // 'default' değeri yerel raw kaynak olarak arandığı için hata logu üretir.
    vibrationPattern: [0, 250, 250, 250],
  });
}

function platform(): 'ios' | 'android' {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}

function environment(): 'production' | 'sandbox' | undefined {
  return Platform.OS === 'ios' ? (__DEV__ ? 'sandbox' : 'production') : undefined;
}

async function saveToken(token: string): Promise<void> {
  currentToken = token;
  await registerPushDevice(token, platform(), environment());
}

export async function registerForPushNotifications(): Promise<string | null> {
  const runtime = await loadRuntime();
  if (!runtime || !runtime.Device.isDevice) return null;

  await ensureAndroidChannel(runtime);

  let permission = await runtime.Notifications.getPermissionsAsync();
  if (permission.status !== 'granted') {
    permission = await runtime.Notifications.requestPermissionsAsync();
  }
  if (permission.status !== 'granted') return null;

  const token = await runtime.Notifications.getDevicePushTokenAsync();
  const value = typeof token.data === 'string' ? token.data : String(token.data);
  if (!value) return null;
  await saveToken(value);
  return value;
}

export async function addPushTokenRefreshListener(): Promise<() => void> {
  const runtime = await loadRuntime();
  if (!runtime) return () => undefined;
  const subscription = runtime.Notifications.addPushTokenListener((token) => {
    const value = typeof token.data === 'string' ? token.data : String(token.data);
    if (value) void saveToken(value).catch(() => undefined);
  });
  return () => subscription.remove();
}

export async function unregisterCurrentPushDevice(): Promise<void> {
  const token = currentToken;
  currentToken = null;
  if (!token) return;
  await unregisterPushDevice(token).catch(() => undefined);
}
