import type { NotificationResponse } from 'expo-notifications';
import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { addPushTokenRefreshListener, registerForPushNotifications } from './push';

const handledResponses = new Set<string>();

function deepLinkOf(response: NotificationResponse): string | null {
  const data = response.notification.request.content.data;
  const link = data && typeof data === 'object' ? (data as Record<string, unknown>).deep_link : null;
  return typeof link === 'string' && link.startsWith('/') ? link : null;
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
