import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/services/supabase';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import {
  deleteConversations,
  hydrateConversationIdentities,
  listConversations,
  markConversationUnread,
  markMessagesDelivered,
  restoreConversations,
  setConversationFlags,
} from './api';
import type { ConversationSummary } from './types';

interface LoadOptions {
  silent?: boolean;
  refresh?: boolean;
}

interface ConversationsCacheEntry {
  items: ConversationSummary[];
  loadedAt: number;
}

// Sohbet listesi önbellekten anında çizilir; rozetler ve bayat veri arkada tamamlanır.
const conversationsCache = new Map<string, ConversationsCacheEntry>();

function writeConversationsCache(
  userId: string,
  items: ConversationSummary[],
  loadedAt: number
): void {
  conversationsCache.delete(userId);
  conversationsCache.set(userId, { items, loadedAt });
  while (conversationsCache.size > 4) {
    const oldest = conversationsCache.keys().next().value;
    if (!oldest) break;
    conversationsCache.delete(oldest);
  }
}

// Sekmeye her dönüşte ağ isteği atılmaz; liste bu süre tazeyse korunur.
const CONVERSATIONS_REVALIDATE_MS = 15_000;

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
        setItems(base);
        itemsRef.current = base;
        setLoadedAt(Date.now());
        lastLoadedAtRef.current = Date.now();
        setError(null);
        setLoading(false);
        setRefreshing(false);
        void hydrateConversationIdentities(base)
          .then((hydrated) => {
            if (!live() || hydrated === base) return;
            const peers = new Map(hydrated.map((item) => [item.id, item.peer]));
            setItems((prev) =>
              prev.map((item) => {
                const peer = peers.get(item.id);
                return peer ? { ...item, peer } : item;
              })
            );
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
        // Önbellekte liste varsa (boş olsa bile) simge göstermeden yalnızca bayat veri tazelenir.
        if (Date.now() - cachedEntry.loadedAt > CONVERSATIONS_REVALIDATE_MS) {
          void load({ silent: true });
        }
        return;
      }
      void load({ silent: false });
    }, [load, user])
  );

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

    const scheduleReload = () => {
      if (refreshTimerRef.current) return;
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        void load({ silent: true });
      }, 600);
    };

    const channel = supabase
      .channel('conversations:list')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        (payload: RealtimePostgresChangesPayload<{ id: string; conversation_id?: string; sender_id?: string }>) => {
          if (
            payload.eventType === 'INSERT' &&
            payload.new &&
            (payload.new as { sender_id?: string }).sender_id !== user.id
          ) {
            const conversationId = (payload.new as { conversation_id?: string }).conversation_id;
            if (conversationId) {
              void markMessagesDelivered(conversationId).catch(() => undefined);
            }
          }
          scheduleReload();
        }
      )
      .subscribe();

    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      void supabase.removeChannel(channel);
    };
  }, [load, user]);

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
