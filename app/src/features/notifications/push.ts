import { Platform } from 'react-native';
import {
  translateCurrentLanguage,
  translateForLanguage,
  type AppLanguage,
} from '@/i18n';
import {
  markPushDeviceNativeCalls,
  registerPushDevice,
  unregisterPushDevice,
} from '@/features/wealth/api';
import { isNativeCallNotificationsAvailable } from '../../../modules/sigo-call-notifications';

/** Sunucudaki message push'larıyla aynı sistem kategori kimliği (iOS aps.category / Android data.categoryId). */
export const MESSAGE_REPLY_CATEGORY_ID = 'sigo_message_reply';
/** Bildirimdeki hızlı yanıt eyleminin kimliği. */
export const MESSAGE_REPLY_ACTION_ID = 'sigo_reply';
/** Sunucudaki gelen arama push'larıyla aynı sistem kategori kimliği (cloudflare/src/push.ts). */
export const INCOMING_CALL_CATEGORY_ID = 'sigo_incoming_call';
/** Gelen arama bildirimindeki "Cevapla" eylemi. */
export const CALL_ACCEPT_ACTION_ID = 'sigo_call_accept';
/** Gelen arama bildirimindeki "Reddet" eylemi. */
export const CALL_DECLINE_ACTION_ID = 'sigo_call_decline';
/** Yayıncının "geri döndü" bildirimiyle aynı sistem kategori kimliği (cloudflare/src/push.ts). */
export const CALL_RETURN_CATEGORY_ID = 'sigo_call_return';
/** Geri dönüş bildirimindeki "Ara" eylemi: doğrudan arama başlatır. */
export const CALL_RETURN_ACTION_ID = 'sigo_call_return_call';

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

/**
 * "Sigo Yayıncılar" odasının bildirim kanalı. Sunucu bu odanın mesajlarında
 * `data.channel = publishers` yollar (supabase/migrations/20270508000000_*.sql
 * ve cloudflare/src/push.ts); kanal kasıtlı olarak ALÇAK önemdedir: ses kısa ve
 * yumuşak bir çalmadır, titreşim ve tepeden bildirim yoktur. Kullanıcı isterse
 * sistem ayarlarından kanalı tamamen kapatabilir.
 */
export const PUBLISHERS_CHANNEL_ID = 'publishers';
/** app.json içindeki expo-notifications `sounds` girdisiyle aynı dosya adı. */
export const PUBLISHERS_SOUND_NAME = 'publisher_chime';
/** iOS push sesinin paket içi dosya adı (worker tarafı aynı adı yollar). */
export const PUBLISHERS_PUSH_SOUND_FILE = 'publisher_chime.wav';

/** Push yükünden sessiz kanal işaretini okur; tanınmayan değer yok sayılır. */
export function pushChannelOf(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const channel = (data as Record<string, unknown>).channel;
  return typeof channel === 'string' && channel === PUBLISHERS_CHANNEL_ID
    ? PUBLISHERS_CHANNEL_ID
    : null;
}

export async function configureNotificationHandler(): Promise<void> {
  const runtime = await loadRuntime();
  if (!runtime) return;
  runtime.Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      // Gelen arama push'u ön planda uygulama içi zil sesiyle çalınır;
      // sistem bildirimi ayrıca ses çalarsa iki ses üst üste biner. Çağrı iptal
      // sinyali ise kullanıcıya hiç gösterilmez (native zili susturmak için).
      const data = notification.request.content.data;
      const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
      const type = record && typeof record.type === 'string' ? record.type : '';
      if (type === 'incoming_call_cancel') {
        return {
          shouldShowBanner: false,
          shouldShowList: false,
          shouldPlaySound: false,
          shouldSetBadge: false,
        };
      }
      const isIncomingCall = type === 'incoming_call';
      // Yayıncı odası: uygulama ön plandayken hiç rahatsız etmez — ne banner ne
      // ses. Uygulama arka plandayken bildirimi sistem zaten sessiz kanaldan
      // (kısa çalma, titreşimsiz) gösterir.
      if (pushChannelOf(record) === PUBLISHERS_CHANNEL_ID) {
        return {
          shouldShowBanner: false,
          shouldShowList: true,
          shouldPlaySound: false,
          shouldSetBadge: true,
        };
      }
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
 * Mesaj bildirimlerine "Yanıtla" metin girişi eylemini ekler. Kategori sistemde
 * kayıtlı olmazsa iOS/Android bildirimi eylemsiz gösterir; uygulama kapalıyken
 * gelen mesajlara bildirimden yanıt verilebilmesi için açılışta/dil değişiminde
 * çağrılır. Eski derlemelerde expo-notifications yoksa sessizce geçilir.
 */
export async function registerNotificationCategories(language?: AppLanguage): Promise<void> {
  const runtime = await loadRuntime();
  if (!runtime) return;
  try {
    const read = (key: Parameters<typeof translateForLanguage>[1]) =>
      language ? translateForLanguage(language, key) : translateCurrentLanguage(key);
    const [reply, send, placeholder, answer, decline, returnCall] = await Promise.all([
      read('messages.reply'),
      read('messages.send'),
      read('messages.messagePlaceholder'),
      read('calls.answer'),
      read('calls.decline'),
      read('calls.returnCard.actionCall'),
    ]);
    await runtime.Notifications.setNotificationCategoryAsync(MESSAGE_REPLY_CATEGORY_ID, [
      {
        identifier: MESSAGE_REPLY_ACTION_ID,
        buttonTitle: reply,
        textInput: {
          submitButtonTitle: send,
          placeholder,
        },
        options: {
          // Eylem arka planda JS çalıştırmadan güvenilir biçimde işlenir:
          // uygulama öne gelir, PushBridge yanıtı alıp mesajı gönderir.
          opensAppToForeground: true,
        },
      },
    ]);
    // Gelen arama bildirimi: uygulama kapalıyken iOS'ta (CallKit henüz yok)
    // bildirimi basılı tutunca/çekince çıkan "Cevapla" / "Reddet" butonları.
    // Uygulama açılır, PushBridge `?action=` parametreli çağrı ekranına gider.
    await runtime.Notifications.setNotificationCategoryAsync(INCOMING_CALL_CATEGORY_ID, [
      {
        identifier: CALL_DECLINE_ACTION_ID,
        buttonTitle: decline,
        options: {
          opensAppToForeground: true,
          isDestructive: true,
        },
      },
      {
        identifier: CALL_ACCEPT_ACTION_ID,
        buttonTitle: answer,
        options: {
          opensAppToForeground: true,
        },
      },
    ]);
    // Yayıncının "geri döndüm" bildirimi: tek "Ara" düğmesi. Uygulama öne
    // gelir, PushBridge yayıncı adına aramayı başlatıp çağrı ekranını açar.
    await runtime.Notifications.setNotificationCategoryAsync(CALL_RETURN_CATEGORY_ID, [
      {
        identifier: CALL_RETURN_ACTION_ID,
        buttonTitle: returnCall,
        options: {
          opensAppToForeground: true,
        },
      },
    ]);
  } catch {
    // Kategori kaydı başarısız olsa da normal bildirimler çalışmaya devam eder.
  }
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
  await runtime.Notifications.setNotificationChannelAsync('incoming_call', {
    name: 'Incoming calls',
    importance: runtime.Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 700, 500, 700, 500, 700],
  });
  // Yayıncı odası kanalı: LOW önem = ses + liste, ama tepeden bildirim yok.
  // Ses paketteki kısa çalmadır; titreşim ve LED kapalı, rozet çalışmaya devam
  // eder. Kullanıcı sistem ayarlarından bu kanalı tek dokunuşla susturabilir.
  await runtime.Notifications.setNotificationChannelAsync(PUBLISHERS_CHANNEL_ID, {
    name: 'Sigo Yayıncılar',
    importance: runtime.Notifications.AndroidImportance.LOW,
    sound: PUBLISHERS_SOUND_NAME,
    enableVibrate: false,
    enableLights: false,
    showBadge: true,
  });
}

/** Süresi dolmuş/yanıtlanmış aramalardan kalan zil bildirimlerini kapatır. */
export async function dismissIncomingCallNotifications(callId?: string): Promise<void> {
  const runtime = await loadRuntime();
  if (!runtime) return;
  try {
    const presented = await runtime.Notifications.getPresentedNotificationsAsync();
    const targets = presented.filter((item) => {
      const data = item.request.content.data;
      if (!data || typeof data !== 'object') return false;
      const record = data as Record<string, unknown>;
      if (record.type !== 'incoming_call') return false;
      return !callId || record.call_id === callId;
    });
    await Promise.all(
      targets.map((item) =>
        runtime.Notifications.dismissNotificationAsync(item.request.identifier).catch(() => undefined)
      )
    );
  } catch {
    // Eski derlemelerde veya desteklenmeyen ortamlarda sessizce geç.
  }
}

function platform(): 'ios' | 'android' {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}

function environment(): 'production' | 'sandbox' | undefined {
  return Platform.OS === 'ios' ? (__DEV__ ? 'sandbox' : 'production') : undefined;
}

async function saveToken(token: string): Promise<void> {
  // Aynı token öne alma/odaklanma tazelemelerinde tekrar sunucuya yazılmaz.
  if (token === currentToken) return;
  await registerPushDevice(token, platform(), environment());
  if (Platform.OS === 'android' && isNativeCallNotificationsAvailable()) {
    // Cihazın native tam ekran arama bildirimini desteklediğini işaretle:
    // sunucu bu cihazlara data-only fullscreen push gönderir.
    await markPushDeviceNativeCalls(token).catch(() => undefined);
  }
  currentToken = token;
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

export type NotificationHealth = {
  /** Sistem düzeyinde bildirim izni verilmiş mi? */
  permission: 'granted' | 'denied' | 'undetermined';
  /** Android 'default' bildirim kanalı var ve kullanıcı tarafından kapatılmamış mı? */
  channelReady: boolean;
};

function normalizedStatus(status: string): NotificationHealth['permission'] {
  if (status === 'granted') return 'granted';
  if (status === 'denied') return 'denied';
  return 'undetermined';
}

/**
 * Uygulama kapalıyken bildirimlerin cihazda gerçekten gösterilebileceğini
 * kontrol eder: izin + Android bildirim kanalı. Ayar ekranındaki uyarı için
 * kullanılır; ağ isteği yapmaz.
 */
export async function getNotificationHealth(): Promise<NotificationHealth> {
  const runtime = await loadRuntime();
  if (!runtime) return { permission: 'denied', channelReady: false };
  const permission = await runtime.Notifications.getPermissionsAsync().catch(() => null);
  const status = normalizedStatus(permission?.status ?? 'undetermined');
  if (Platform.OS !== 'android') return { permission: status, channelReady: true };
  let channelReady = false;
  try {
    await ensureAndroidChannel(runtime);
    const channel = await runtime.Notifications.getNotificationChannelAsync('default');
    channelReady =
      !!channel && channel.importance !== runtime.Notifications.AndroidImportance.NONE;
  } catch {
    channelReady = false;
  }
  return { permission: status, channelReady };
}

let refreshing: Promise<void> | null = null;

/**
 * Android uygulaması öne geldiğinde bildirim kanalını/iznini tazeler. Kullanıcı
 * bildirim iznini sistem ayarlarından yeni açtıysa cihaz token'ı yeniden
 * kaydedilir (izin ilk açılışta reddedildiyse token hiç kaydedilmemiş olur).
 * Burada izin penceresi AÇILMAZ; token değişmediyse sunucuya istek atılmaz.
 */
export async function refreshNotificationRegistration(): Promise<void> {
  if (Platform.OS !== 'android') return;
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const runtime = await loadRuntime();
    if (!runtime || !runtime.Device.isDevice) return;
    await ensureAndroidChannel(runtime);
    const permission = await runtime.Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') return;
    const token = await runtime.Notifications.getDevicePushTokenAsync();
    const value = typeof token.data === 'string' ? token.data : String(token.data);
    if (!value) return;
    await saveToken(value);
  })()
    .catch(() => undefined)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}
