import type { NotificationResponse } from 'expo-notifications';
import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { gateLink } from '@/features/appUpdate/config';
import { useAuth } from '@/contexts/AuthContext';
import {
  addPushTokenRefreshListener,
  refreshNotificationRegistration,
  registerForPushNotifications,
} from './push';

const handledResponses = new Set<string>();

function dataOf(response: NotificationResponse): Record<string, unknown> | null {
  const data = response.notification.request.content.data;
  return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
}

/**
 * Bildirimdeki derin bağlantı. Kullanıcı yapımla olmayan bir hedefe
 * (`data.min_version`) dokunuyorsa bağlantı hiç açılmaz, güncelleme
 * karşılama ekranı açılır.
 */
function deepLinkOf(response: NotificationResponse): Href | null {
  const data = dataOf(response);
  const link =
    typeof data?.deep_link === 'string' && data.deep_link.startsWith('/') ? data.deep_link : null;
  return link ? (gateLink(link as Href, data) as Href) : null;
}

export function PushBridge() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!user) return;
    let active = true;
    let dispose: (() => void) | null = null;
    void registerForPushNotifications().catch(() => undefined);
    void addPushTokenRefreshListener()
      .then((cleanup) => {
        if (active) dispose = cleanup;
        else cleanup();
      })
      .catch(() => undefined);
    return () => {
      active = false;
      dispose?.();
    };
  }, [user]);

  // Android'de kullanıcı sistem ayarlarından bildirim iznini açıp uygulamaya
  // döndüğünde token'ı yeniden kaydet; ilk açılışta izin reddedildiyse cihaz
  // sunucuda hiç kayıtlı olmaz ve kapalıyken bildirim gelmez.
  useEffect(() => {
    if (!user) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshNotificationRegistration();
    });
    return () => subscription.remove();
  }, [user]);

  useEffect(() => {
    // Oturum geri yüklenmeden çağrı ekranı açılırsa RPC yetkisiz döner ve
    // "geçersiz arama" kartı görünür; bu yüzden tepki kullanıcı hazır olunca işlenir.
    if (!user) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;
    void import('expo-notifications')
      .then((Notifications) => {
        if (!active) return;
        const handle = (response: NotificationResponse) => {
          const id = response.notification.request.identifier;
          if (handledResponses.has(id)) return;
          handledResponses.add(id);
          const link = deepLinkOf(response);
          if (link) router.push(link as Href);
          // Son bildirim yanıtı temizlenmezse uygulama sonraki soğuk
          // açılışlarında aynı eski derin bağlantıyı tekrar açar.
          void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
        };
        const subscription = Notifications.addNotificationResponseReceivedListener(handle);
        unsubscribe = () => subscription.remove();
        Notifications.getLastNotificationResponseAsync()
          .then((response) => {
            if (response) handle(response);
          })
          .catch(() => undefined);
      })
      .catch(() => undefined);

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [router, user]);

  // Uygulama ön plandayken gelen arama push'u ekranı kendiliğinden açar.
  // Çağrı ekranı zaten açıksa (Realtime yolu) mükerrer bildirim kapatılır.
  useEffect(() => {
    if (!user) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;
    void import('expo-notifications')
      .then((Notifications) => {
        if (!active) return;
        const subscription = Notifications.addNotificationReceivedListener((notification) => {
          const data = notification.request.content.data;
          if (!data || typeof data !== 'object') return;
          const record = data as Record<string, unknown>;
          if (record.type !== 'incoming_call') return;
          const link =
            typeof record.deep_link === 'string' && record.deep_link.startsWith('/')
              ? record.deep_link
              : null;
          if (!link) return;
          if (pathname === link) {
            void Notifications.dismissNotificationAsync(notification.request.identifier).catch(
              () => undefined
            );
            return;
          }
          router.push(link as Href);
        });
        unsubscribe = () => subscription.remove();
      })
      .catch(() => undefined);

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [pathname, router, user]);

  return null;
}
