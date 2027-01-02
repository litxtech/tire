import type { NotificationResponse } from 'expo-notifications';
import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Alert, AppState } from 'react-native';
import { gateLink, notificationNeedsUpdate } from '@/features/appUpdate/config';
import { callErrorMessage } from '@/features/calls/api';
import { silenceCallTone } from '@/features/calls/callToneEngine';
import { startCallFromBridge } from '@/features/calls/startCallBridge';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import { normalizeAdminDeepLink } from './adminLinks';
import { agencyAdminPushLink, agencySchemeLink } from './agencyAdmin';
import {
  CALL_ACCEPT_ACTION_ID,
  CALL_DECLINE_ACTION_ID,
  CALL_RETURN_ACTION_ID,
  MESSAGE_REPLY_ACTION_ID,
  addPushTokenRefreshListener,
  refreshNotificationRegistration,
  registerForPushNotifications,
  registerNotificationCategories,
} from './push';
import { conversationIdFromNotification, sendNotificationReply } from './quickReply';

const handledResponses = new Set<string>();

/**
 * Sunucu destek push'ları tarihsel olarak `/support/<id>` üretiyor; uygulamada
 * bu ekran `/help/<id>` yolunda. Eski kuyruk satırları da doğru ekrana düşsün.
 */
function normalizePushLink(link: string): string {
  if (link === '/support') return '/help';
  if (link.startsWith('/support/')) return `/help/${link.slice('/support/'.length)}`;
  // Seans ayır ekranı istemciden kaldırıldı; önceden kuyruğa düşmüş
  // `/sessions?...` bildirim bağlantıları boş bağlantıya dönüşür ve ekran açmaz.
  if (link === '/sessions' || link.startsWith('/sessions?') || link.startsWith('/sessions/')) {
    return '';
  }
  // Web yönetim panelinde kalan yönetici bağlantıları (aynı cihaz hesapları,
  // sorunlu hesaplar, satıcılar) uygulama içi karşılıklarına çevrilir.
  if (link.startsWith('/admin/')) return normalizeAdminDeepLink(link);
  return link;
}

function dataOf(response: NotificationResponse): Record<string, unknown> | null {
  const data = response.notification.request.content.data;
  return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
}

/**
 * Gelen arama bildirimindeki "Cevapla"/"Reddet" eylemi çağrı ekranını
 * `?action=accept|decline` parametresiyle açar; ekran çağrı yüklenince eylemi
 * kendisi uygular (iOS bildirim aksiyonları ve Android yerel bildirim butonları
 * aynı yolu kullanır).
 */
function callActionLink(
  data: Record<string, unknown> | null,
  actionId: string
): Href | null {
  if (!data) return null;
  if (actionId !== CALL_ACCEPT_ACTION_ID && actionId !== CALL_DECLINE_ACTION_ID) return null;
  const callId = typeof data.call_id === 'string' ? data.call_id.trim() : '';
  if (!callId) return null;
  // Butona basıldığı anda zil çalmayı bırakır; çağrı ekranı yüklenene kadar
  // sesin devam etmesini beklemeden susturur.
  silenceCallTone(callId);
  const action = actionId === CALL_ACCEPT_ACTION_ID ? 'accept' : 'decline';
  return `/call/${encodeURIComponent(callId)}?action=${action}` as Href;
}

/**
 * Bildirimdeki derin bağlantı. Kullanıcı yapımla olmayan bir hedefe
 * (`data.min_version`) dokunuyorsa bağlantı hiç açılmaz, güncelleme
 * karşılama ekranı açılır. Sunucu deep_link göndermemiş olsa bile
 * conversation_id / live_id alanlarından hedef çıkarılır.
 */
function deepLinkOf(response: NotificationResponse): Href | null {
  const data = dataOf(response);
  // Yeni sunucu, eski yapıların bilinmeyen rotaya gitmemesi için deep_link'i
  // güvenli /notifications yapar; gerçek hedef deep_link_v2 alanındadır.
  const linkValue =
    typeof data?.deep_link_v2 === 'string' && data.deep_link_v2.startsWith('/')
      ? data.deep_link_v2
      : data?.deep_link;
  const rawLink = typeof linkValue === 'string' ? (agencySchemeLink(linkValue) ?? linkValue) : null;
  const direct =
    rawLink && rawLink.startsWith('/') ? normalizePushLink(rawLink) : null;
  let link = direct ?? agencyAdminPushLink(data);
  if (!link && data) {
    const conversationId = conversationIdFromNotification(data);
    if (conversationId) link = `/chat/${conversationId}`;
    else if (typeof data.live_id === 'string' && data.live_id.trim()) {
      link = `/live/${encodeURIComponent(data.live_id.trim())}`;
    }
  }
  return link ? (gateLink(link as Href, data) as Href) : null;
}

export function PushBridge() {
  const { user, loading } = useAuth();
  const { t, language } = useI18n();
  const router = useRouter();
  const pathname = usePathname();

  // Sistem bildirim eylemi ("Yanıtla" metin girişi) cihazda kayıtlı olmazsa
  // bildirim eylemsiz gelir. Dil değişince düğme/ipucu metinleri yenilenir.
  useEffect(() => {
    void registerNotificationCategories(language);
  }, [language]);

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

  // Oturum yoksa (çıkış yapılmış) eski bildirim yanıtı takılı kalmasın;
  // sonraki girişte dakikalar önceki bir bildirim ekranı açılmasın.
  useEffect(() => {
    if (loading || user) return;
    let active = true;
    void import('expo-notifications')
      .then((Notifications) => {
        if (active) return Notifications.clearLastNotificationResponseAsync();
        return undefined;
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [loading, user]);

  useEffect(() => {
    // Oturum geri yüklenmeden çağrı ekranı açılırsa RPC yetkisiz döner ve
    // "geçersiz arama" kartı görünür; bu yüzden tepki kullanıcı hazır olunca işlenir.
    if (!user) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;
    void import('expo-notifications')
      .then((Notifications) => {
        if (!active) return;
        const clearLast = () => {
          void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
        };
        const handle = (response: NotificationResponse) => {
          const request = response.notification.request;
          const key = `${request.identifier}:${response.actionIdentifier}`;
          if (handledResponses.has(key)) return;
          handledResponses.add(key);
          const data = dataOf(response);
          const text = typeof response.userText === 'string' ? response.userText.trim() : '';
          const replyConversationId =
            response.actionIdentifier === MESSAGE_REPLY_ACTION_ID && text && !notificationNeedsUpdate(data)
              ? conversationIdFromNotification(data)
              : null;
          if (replyConversationId) {
            // Hızlı yanıt: uygulama öne gelmiş olsa da sohbeti açmadan mesajı
            // doğrudan gönder; başarısızlıkta kuyruğa alınıp sohbet açılır.
            void sendNotificationReply(replyConversationId, text)
              .then(() => {
                void Notifications.dismissNotificationAsync(request.identifier).catch(() => undefined);
              })
              .catch(() => {
                const link = deepLinkOf(response);
                if (link) router.push(link as Href);
              })
              .finally(clearLast);
            return;
          }
          if (response.actionIdentifier === CALL_RETURN_ACTION_ID) {
            // Yayıncının "geri döndüm" bildirimindeki "Ara": bildirimi gönderen
            // yayıncıyı (callee) normal arama akışıyla ara.
            const rawTarget = data?.callee_id ?? data?.target_user_id ?? data?.actor_id;
            const targetId = typeof rawTarget === 'string' ? rawTarget.trim() : '';
            if (targetId) {
              void startCallFromBridge(targetId)
                .then(() =>
                  Notifications.dismissNotificationAsync(request.identifier).catch(() => undefined)
                )
                .catch((error) => {
                  // Aynı bildirimden yeniden denenebilsin.
                  handledResponses.delete(key);
                  Alert.alert(t('calls.errorTitle'), t(callErrorMessage(error)));
                })
                .finally(clearLast);
              return;
            }
          }
          const link = callActionLink(data, response.actionIdentifier) ?? deepLinkOf(response);
          if (link) router.push(link as Href);
          // Son bildirim yanıtı temizlenmezse uygulama sonraki soğuk
          // açılışlarında aynı eski derin bağlantıyı tekrar açar.
          clearLast();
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
  }, [router, t, user]);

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
