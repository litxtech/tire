import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/services/supabase';
import { realtimeTopic } from '@/services/realtimeTopic';
import { fetchBadgeTotal, fetchUnreadNotifications, markNotificationsRead } from './api';
import { syncBadgeCount } from './push';

interface NotificationsContextValue {
  unread: number;
  messageUnread: number;
  setUnread: (value: number) => void;
  refresh: () => Promise<void>;
  markAllRead: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

/** Açılışta Realtime kanalının bağlanma ertelemesi (ms); ilk sayım beklemiyor. */
const STARTUP_CHANNEL_DELAY_MS = 800;

/**
 * Okunmamış bildirim sayısını uygulama genelinde tutar; sekme rozeti,
 * Realtime ve uygulama öne gelme telafisi buradan beslenir.
 *
 * İkon rozeti ayrı tutulur: Bildirimler sekmesi yalnızca merkezdeki satırları
 * sayarken, işletim sistemi rozeti okunmamış sohbet mesajlarını da içerir
 * (mesajlar bilinçli olarak bildirim merkezine yazılmıyor). Mesajlar sekmesi
 * rozeti iki toplamın farkından türetilir; ayrı bir sayaç tutulmaz.
 */
export function NotificationsProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [unread, setUnread] = useState(0);
  const [messageUnread, setMessageUnread] = useState(0);
  const [badge, setBadge] = useState(0);
  // Hangi kullanıcı için sunucudan doğrulanmış rozet değeri var? Soğuk
  // başlangıçta ilk sayım gelmeden 0 yazıp mevcut ikon rozetini silmemek için.
  const [badgeReadyFor, setBadgeReadyFor] = useState<string | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const [notificationResult, badgeResult] = await Promise.allSettled([
      fetchUnreadNotifications(),
      fetchBadgeTotal(),
    ]);
    const notificationCount =
      notificationResult.status === 'fulfilled' ? notificationResult.value : null;
    const badgeCount = badgeResult.status === 'fulfilled' ? badgeResult.value : null;
    if (notificationCount !== null) setUnread(notificationCount);
    if (badgeCount !== null) {
      setBadge(badgeCount);
      setBadgeReadyFor(userId);
    }
    // Mesaj sayısı yalnızca iki toplam birlikte alınabildiğinde güncellenir;
    // aksi halde Bildirimler sayfasındaki okundu işlemleri mesaj rozetini bozar.
    if (notificationCount !== null && badgeCount !== null) {
      setMessageUnread(Math.max(0, badgeCount - notificationCount));
    }
  }, [userId]);

  // Aynı sohbete art arda gelen mesajlarda tekrar tekrar sayım yapmayı önler.
  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => {
      void refresh();
    }, 500);
  }, [refresh]);

  // İlk sayılar sunucudan bir kez çekilir; sonrası Realtime ve AppState ile güncel kalır.
  useEffect(() => {
    if (!userId) return;
    void refresh();
  }, [refresh, userId]);

  // Gelen bildirimler anında rozete yansır; RLS yalnızca sahibine satır gönderir.
  // Mesajlar ve okundu işaretlemeleri (conversation_participants.last_read_at)
  // bildirim merkezine satır yazmadığı için onlar da dinlenir.
  //
  // Soğuk açılışta ilk sayılar zaten ağdan çekilir; Realtime kanalı ise kısa bir
  // ertelemeyle bağlanır. Böylece açılış karesinde WebSocket kurulumu ve kanal
  // abonelikleri ilk ekranın çizilme işini yavaşlatmaz; ilk sayım ile kanal
  // arasındaki kısa boşluk zaten tekrarlanan sayım telafisiyle kapanır.
  useEffect(() => {
    if (!userId) return;
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const startChannel = () => {
      if (!active) return;
      try {
        channel = supabase
          .channel(realtimeTopic(`notifications-badge:${userId}`))
            .on(
              'postgres_changes',
              { event: 'INSERT', schema: 'public', table: 'notifications' },
              (payload) => {
                if (!active) return;
                const row = payload.new as { user_id?: string } | undefined;
                if (row?.user_id !== userId) return;
                setUnread((current) => current + 1);
                setBadge((current) => current + 1);
              }
            )
            .on(
              'postgres_changes',
              { event: 'UPDATE', schema: 'public', table: 'notifications' },
              (payload) => {
                if (!active) return;
                const row = payload.new as { user_id?: string; read_at?: string | null } | undefined;
                if (row?.user_id !== userId) return;
                // Okundu işaretlemeleri (tek satır veya toplu) rozeti de küçültmeli;
                // yalnızca "yeniden okunmamışa dönen" satırlarda değil, her
                // değişimde sunucu toplamı yeniden çekilir.
                scheduleRefresh();
              }
            )
            .on(
              'postgres_changes',
              { event: 'DELETE', schema: 'public', table: 'notifications' },
              () => {
                if (!active) return;
                // Silinen okunmamış bildirimler ikon rozetinden de düşmeli.
                scheduleRefresh();
              }
            )
            .on(
              'postgres_changes',
              { event: '*', schema: 'public', table: 'messages' },
              () => {
                if (!active) return;
                scheduleRefresh();
              }
            )
            .on(
              'postgres_changes',
              { event: 'UPDATE', schema: 'public', table: 'conversation_participants' },
              () => {
                if (!active) return;
                scheduleRefresh();
              }
            )
            .subscribe();
      } catch {
        channel = null;
      }
    };

    const channelTimer = setTimeout(startChannel, STARTUP_CHANNEL_DELAY_MS);

    return () => {
      active = false;
      clearTimeout(channelTimer);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [scheduleRefresh, userId]);

  // Uygulama ikonundaki rozet her sayaç değişiminde işletim sistemiyle eşitlenir.
  // Oturum kapanınca rozet sıfırlanır; ilk doğrulanmış sayım gelmeden yazılmaz.
  useEffect(() => {
    if (!userId) {
      void syncBadgeCount(0);
      return;
    }
    if (badgeReadyFor === userId) void syncBadgeCount(badge);
  }, [badge, badgeReadyFor, userId]);

  // Arka planda kaçırılan Realtime olaylarını telafi et.
  useEffect(() => {
    if (!userId) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh, userId]);

  const markAllRead = useCallback(async () => {
    if (!userId) return;
    try {
      const remaining = await markNotificationsRead();
      setUnread(remaining);
      // Merkez okundu sayılınca toplamdan yalnızca okunan bildirimler düşülür;
      // okunmamış mesaj sayısı yeni toplamdan yeniden hesaplanır.
      fetchBadgeTotal()
        .then((total) => {
          setBadge(total);
          setBadgeReadyFor(userId);
          setMessageUnread(Math.max(0, total - remaining));
        })
        .catch(() => undefined);
    } catch {
      // Okundu işaretlenemezse sayaç korunur; sayfa açılışında tekrar denenir.
    }
  }, [userId]);

  const value = useMemo<NotificationsContextValue>(
    () => ({
      unread: userId ? unread : 0,
      messageUnread: userId ? messageUnread : 0,
      setUnread,
      refresh,
      markAllRead,
    }),
    [markAllRead, messageUnread, refresh, unread, userId]
  );

  return (
    <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsContextValue {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error('useNotifications must be used within NotificationsProvider');
  }
  return context;
}
