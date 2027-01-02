import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/services/supabase';
import { realtimeTopic } from '@/services/realtimeTopic';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import {
  deleteConversations,
  fetchLastMessageStatuses,
  hydrateConversationIdentities,
  listConversations,
  markConversationUnread,
  markMessagesDelivered,
  restoreConversations,
  setConversationFlags,
} from './api';
import {
  conversationsVersion,
  subscribeConversationsChanged,
} from './conversationsSignal';
import {
  hasPendingConversationReads,
  subscribeConversationReads,
  takePendingConversationReads,
} from './readSignal';
import type { ChatPeer, ConversationSummary } from './types';

/** İki sohbet eşi aynı içerikte mi? (Rozet tazelemesi yalnız değişeni değiştirir.) */
function samePeer(a: ChatPeer, b: ChatPeer): boolean {
  return (
    a.id === b.id &&
    a.username === b.username &&
    a.firstName === b.firstName &&
    a.lastName === b.lastName &&
    a.avatarUrl === b.avatarUrl &&
    a.countryCode === b.countryCode &&
    a.identityVerified === b.identityVerified &&
    a.identityGender === b.identityGender &&
    (a.pricePerMinute ?? null) === (b.pricePerMinute ?? null) &&
    (a.supporterTier ?? null) === (b.supporterTier ?? null) &&
    a.language === b.language
  );
}

/** Sunucudan gelen satır mevcut satırla birebir aynı mı? */
function sameConversation(a: ConversationSummary, b: ConversationSummary): boolean {
  if (a === b) return true;
  if (
    a.id !== b.id ||
    a.kind !== b.kind ||
    a.online !== b.online ||
    a.lastSeenAt !== b.lastSeenAt ||
    a.unreadCount !== b.unreadCount ||
    a.pinned !== b.pinned ||
    a.archived !== b.archived ||
    a.muted !== b.muted ||
    a.lastReadAt !== b.lastReadAt ||
    a.lastMessageAt !== b.lastMessageAt ||
    a.lastMessagePreview !== b.lastMessagePreview ||
    a.lastMessageKind !== b.lastMessageKind ||
    (a.lastMessageStatus ?? null) !== (b.lastMessageStatus ?? null) ||
    (a.firstUnreadAt ?? null) !== (b.firstUnreadAt ?? null) ||
    (a.muteUntil ?? null) !== (b.muteUntil ?? null) ||
    (a.notifMode ?? null) !== (b.notifMode ?? null) ||
    !samePeer(a.peer, b.peer)
  ) {
    return false;
  }
  if (a.room === b.room) return true;
  if (!a.room || !b.room) return false;
  return JSON.stringify(a.room) === JSON.stringify(b.room);
}

/**
 * Sessiz tazelemelerde değişmeyen satırlar ÖNCEKİ nesne referansını korur.
 * Satırlar memo'ludur (ConversationRow); böylece her realtime tazelemesinde
 * tüm satırlar yeniden çizilip liste zıplamaz. Hiçbir şey değişmediyse aynı
 * dizi döner ve React güncellemeyi tamamen atlar.
 */
function reconcileConversations(
  prev: ConversationSummary[],
  next: ConversationSummary[]
): ConversationSummary[] {
  if (prev.length === 0) return next;
  const prevById = new Map(prev.map((item) => [item.id, item]));
  let changed = prev.length !== next.length;
  const merged = next.map((item, index) => {
    const before = prevById.get(item.id);
    if (before && sameConversation(before, item)) {
      if (prev[index] !== before) changed = true;
      return before;
    }
    changed = true;
    return item;
  });
  return changed ? merged : prev;
}

interface LoadOptions {
  silent?: boolean;
  refresh?: boolean;
}

interface ConversationsCacheEntry {
  items: ConversationSummary[];
  loadedAt: number;
  /** Önbellek yazıldığı andaki değişiklik sinyali sürümü. */
  version: number;
}

// Sohbet listesi önbellekten anında çizilir; rozetler ve bayat veri arkada tamamlanır.
const conversationsCache = new Map<string, ConversationsCacheEntry>();

function writeConversationsCache(
  userId: string,
  items: ConversationSummary[],
  loadedAt: number
): void {
  conversationsCache.delete(userId);
  conversationsCache.set(userId, { items, loadedAt, version: conversationsVersion() });
  while (conversationsCache.size > 4) {
    const oldest = conversationsCache.keys().next().value;
    if (!oldest) break;
    conversationsCache.delete(oldest);
  }
}

// Sekmeye her dönüşte ağ isteği atılmaz; liste bu süre tazeyse korunur.
const CONVERSATIONS_REVALIDATE_MS = 15_000;

type MessageChangePayload = RealtimePostgresChangesPayload<{
  id: string;
  conversation_id?: string;
  sender_id?: string;
  message_id?: string;
}>;

// realtime-js aynı topic'li kanalı YENİDEN KULLANIR ve joined/joining durumdaki
// bir kanala `postgres_changes` callback eklemek istisna fırlatır. `removeChannel`
// asenkron olduğu için (sunucudan "leave" onayı beklenir) efekt her yeniden
// çalıştığında — kullanıcı nesnesi tazelendiğinde, ekrandan çıkılıp dönüldüğünde,
// Fast Refresh'te — eski kanal hâlâ yaşıyor olur ve `channel('conversations:list')`
// o kanalı döndürüp çökertirdi. Bu yüzden: kanal modül düzeyinde TEK tutulur,
// olaylar JS seviyesinde dinleyicilere dağıtılır ve her yeni nesil benzersiz
// topic alır; böylece canlı bir kanalın üzerine asla callback eklenmez.
const conversationsListeners = new Set<(payload: MessageChangePayload) => void>();
let conversationsChannel: ReturnType<typeof supabase.channel> | null = null;
let conversationsTeardown: ReturnType<typeof setTimeout> | null = null;

/** Son dinleyici sonrası bekleme payı: art arda remount'larda kanal churn'ünü keser. */
const CONVERSATIONS_CHANNEL_GRACE_MS = 1_500;

function subscribeConversationsChanges(
  listener: (payload: MessageChangePayload) => void
): () => void {
  conversationsListeners.add(listener);
  if (conversationsTeardown) {
    clearTimeout(conversationsTeardown);
    conversationsTeardown = null;
  }

  if (!conversationsChannel) {
    const topic = realtimeTopic('conversations:list');
    const channel = supabase
      .channel(topic)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        (payload: MessageChangePayload) => {
          for (const entry of conversationsListeners) entry(payload);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'message_receipts' },
        (payload: MessageChangePayload) => {
          for (const entry of conversationsListeners) entry(payload);
        }
      )
      .subscribe();
    conversationsChannel = channel;
  }

  return () => {
    conversationsListeners.delete(listener);
    if (conversationsListeners.size > 0 || conversationsTeardown) return;
    conversationsTeardown = setTimeout(() => {
      conversationsTeardown = null;
      const channel = conversationsChannel;
      conversationsChannel = null;
      if (channel) void supabase.removeChannel(channel);
    }, CONVERSATIONS_CHANNEL_GRACE_MS);
  };
}

export function useConversations() {
  const { user } = useAuth();
  const initialEntry = user ? conversationsCache.get(user.id) ?? null : null;
  const [items, setItems] = useState<ConversationSummary[]>(initialEntry?.items ?? []);
  const [loadedAt, setLoadedAt] = useState(initialEntry?.loadedAt ?? 0);
  const [loading, setLoading] = useState(!initialEntry);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const mountedRef = useRef(true);
  const itemsRef = useRef<ConversationSummary[]>(initialEntry?.items ?? []);
  const lastLoadedAtRef = useRef(initialEntry?.loadedAt ?? 0);
  const userRef = useRef(user);
  const requestRef = useRef(0);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hesap değişince önceki hesabın listesi gösterilmez; yeni hesabın önbelleği varsa anında çizilir.
  const currentUserId = user?.id ?? null;
  const [cacheUserId, setCacheUserId] = useState<string | null>(currentUserId);
  if (cacheUserId !== currentUserId) {
    const next = currentUserId ? conversationsCache.get(currentUserId) ?? null : null;
    setCacheUserId(currentUserId);
    setItems(next?.items ?? []);
    setLoadedAt(next?.loadedAt ?? 0);
    setLoading(!next);
    setRefreshing(false);
    setError(null);
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Ref'leri ve önbelleği tek yerde güncelle; iyimser değişiklikler de önbelleğe yansır.
  useEffect(() => {
    itemsRef.current = items;
    lastLoadedAtRef.current = loadedAt;
    userRef.current = user;
    if (user?.id && loadedAt > 0) {
      writeConversationsCache(user.id, items, loadedAt);
    }
  }, [items, loadedAt, user]);

  const load = useCallback(
    async (options: LoadOptions = {}) => {
      if (!user) {
        setLoading(false);
        return;
      }
      const loadUserId = user.id;
      const requestId = ++requestRef.current;
      const live = () =>
        mountedRef.current &&
        requestRef.current === requestId &&
        userRef.current?.id === loadUserId;
      if (options.refresh) setRefreshing(true);
      try {
        // Liste satırları hemen gelir; kimlik rozetleri ayrı istekte sonradan birleşir.
        const base = await listConversations(undefined, { includeBadges: false });
        if (!live()) return;
        // Son mesajın tik durumu (gitti/okundu) listeye hemen yansısın.
        let statuses: Awaited<ReturnType<typeof fetchLastMessageStatuses>> = new Map();
        try {
          statuses = await fetchLastMessageStatuses(base, loadUserId);
        } catch {
          statuses = new Map();
        }
        if (!live()) return;
        const withStatus = base.map((item) => ({
          ...item,
          lastMessageStatus: statuses.get(item.id) ?? null,
        }));
        const merged = reconcileConversations(itemsRef.current, withStatus);
        itemsRef.current = merged;
        setItems(merged);
        setLoadedAt(Date.now());
        lastLoadedAtRef.current = Date.now();
        setError(null);
        setLoading(false);
        setRefreshing(false);
        void hydrateConversationIdentities(base)
          .then((hydrated) => {
            if (!live() || hydrated === base) return;
            const peers = new Map(hydrated.map((item) => [item.id, item.peer]));
            setItems((prev) => {
              let changed = false;
              const next = prev.map((item) => {
                const peer = peers.get(item.id);
                if (!peer) return item;
                if (
                  item.peer.identityVerified === peer.identityVerified &&
                  item.peer.identityGender === peer.identityGender &&
                  (item.peer.pricePerMinute ?? null) === (peer.pricePerMinute ?? null)
                ) {
                  return item;
                }
                changed = true;
                return { ...item, peer };
              });
              return changed ? next : prev;
            });
          })
          .catch(() => undefined);
      } catch (loadError) {
        if (!live()) return;
        if (!options.silent) {
          setError(loadError instanceof DataError ? loadError.messageKey : 'errors.loadFailed');
        }
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      const cachedEntry = conversationsCache.get(user.id) ?? null;
      if (cachedEntry) {
        // Önbellekte liste varsa (boş olsa bile) simge göstermeden yalnızca
        // bayat veri tazelenir. Grup kurma/katılma/ayrılma sinyali geldiyse
        // süre dolmasa bile yeniden yüklenir.
        if (
          Date.now() - cachedEntry.loadedAt > CONVERSATIONS_REVALIDATE_MS ||
          cachedEntry.version !== conversationsVersion()
        ) {
          void load({ silent: true });
        }
        return;
      }
      void load({ silent: false });
    }, [load, user])
  );

  // Grup kurma/katılma/ayrılma gibi messages tablosuna yazmayan işlemlerden
  // sonra liste ekranda açıksa hemen tazelenir. Ekran kapalıyken sinyal
  // sürümü önbellekte saklanır ve bir sonraki odaklanmada tazeleme yapılır.
  useEffect(() => {
    if (!user) return undefined;
    return subscribeConversationsChanged(() => {
      void load({ silent: true });
    });
  }, [load, user]);

  // Uygulama arka plandan dönünce kaçırılan Realtime olayları sessizce telafi edilir.
  useEffect(() => {
    if (!user) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (
        state === 'active' &&
        lastLoadedAtRef.current > 0 &&
        Date.now() - lastLoadedAtRef.current > CONVERSATIONS_REVALIDATE_MS
      ) {
        void load({ silent: true });
      }
    });
    return () => subscription.remove();
  }, [load, user]);

  useEffect(() => {
    if (!user) return;
    const selfId = user.id;

    const scheduleReload = () => {
      if (refreshTimerRef.current) return;
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        void load({ silent: true });
      }, 600);
    };

    const unsubscribe = subscribeConversationsChanges((payload) => {
      if (
        payload.eventType === 'INSERT' &&
        payload.new &&
        (payload.new as { sender_id?: string }).sender_id !== selfId
      ) {
        const conversationId = (payload.new as { conversation_id?: string }).conversation_id;
        if (conversationId) {
          void markMessagesDelivered(conversationId).catch(() => undefined);
        }
      }
      scheduleReload();
    });

    return () => {
      unsubscribe();
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
    };
  }, [load, user]);

  // Okunan sohbetin rozeti anında sıfırlanır: sohbet ekranı okumayı bildirir,
  // liste sunucunun bir sonraki tazelemesini beklemeden "okundu" gösterir.
  useEffect(() => {
    const readerId = currentUserId;
    if (!readerId) return undefined;
    const applyReads = () => {
      const ids = takePendingConversationReads(readerId);
      if (ids.length === 0) return;
      const readIds = new Set(ids);
      const readAt = new Date().toISOString();
      setItems((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (!readIds.has(item.id)) return item;
          if (item.unreadCount === 0 && item.firstUnreadAt == null) return item;
          changed = true;
          return { ...item, unreadCount: 0, firstUnreadAt: null, lastReadAt: readAt };
        });
        return changed ? next : prev;
      });
    };
    const unsubscribe = subscribeConversationReads((changedUserId) => {
      if (changedUserId === readerId) applyReads();
    });
    if (hasPendingConversationReads(readerId)) {
      // Lint kuralı: efekt gövdesinde doğrudan setState yerine mikro-görevde uygula.
      void Promise.resolve().then(applyReads);
    }
    return unsubscribe;
  }, [currentUserId]);

  const setFlags = useCallback(
    async (conversationId: string, flags: { pinned?: boolean; archived?: boolean; muted?: boolean }) => {
      setItems((prev) =>
        prev.map((item) =>
          item.id === conversationId
            ? {
                ...item,
                pinned: flags.pinned ?? item.pinned,
                archived: flags.archived ?? item.archived,
                muted: flags.muted ?? item.muted,
              }
            : item
        )
      );
      try {
        await setConversationFlags(conversationId, flags);
      } catch {
        await load({ silent: true });
      }
    },
    [load]
  );

  const markUnread = useCallback(
    async (conversationId: string) => {
      setItems((prev) =>
        prev.map((item) =>
          item.id === conversationId ? { ...item, unreadCount: Math.max(1, item.unreadCount) } : item
        )
      );
      try {
        await markConversationUnread(conversationId);
      } catch {
        await load({ silent: true });
      }
    },
    [load]
  );

  // Sohbeti yalnızca bu kullanıcı için siler; karşı tarafın geçmişi korunur.
  // Yeni bir mesaj gelirse sunucu sohbeti yeniden listeler.
  const deleteMany = useCallback(
    async (conversationIds: string[]) => {
      const ids = [...new Set(conversationIds)];
      if (!ids.length) return;
      setItems((prev) => prev.filter((item) => !ids.includes(item.id)));
      try {
        await deleteConversations(ids);
      } catch (error) {
        await load({ silent: true });
        throw error;
      }
    },
    [load]
  );

  const restoreMany = useCallback(
    async (conversationIds: string[]) => {
      if (!conversationIds.length) return;
      await restoreConversations(conversationIds);
      await load({ silent: true });
    },
    [load]
  );

  return {
    items,
    loading,
    refreshing,
    error,
    refresh: () => load({ refresh: true }),
    reload: () => load({ silent: false }),
    setFlags,
    markUnread,
    deleteMany,
    restoreMany,
  };
}
