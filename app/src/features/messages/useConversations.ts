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

// Sekmeye her dönüşte ağ isteği atılmaz; liste bu süre tazeyse korunur.
const CONVERSATIONS_REVALIDATE_MS = 15_000;

export function useConversations() {
  const { user } = useAuth();
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const mountedRef = useRef(true);
  const itemsRef = useRef<ConversationSummary[]>([]);
  const lastLoadedAtRef = useRef(0);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(
    async (options: LoadOptions = {}) => {
      if (!user) {
        setLoading(false);
        return;
      }
      if (options.refresh) setRefreshing(true);
      try {
        const rows = await listConversations();
        if (!mountedRef.current) return;
        setItems(rows);
        setError(null);
        lastLoadedAtRef.current = Date.now();
      } catch (loadError) {
        if (!mountedRef.current) return;
        if (!options.silent) {
          setError(loadError instanceof DataError ? loadError.messageKey : 'errors.loadFailed');
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [user]
  );

  useFocusEffect(
    useCallback(() => {
      // Elde liste varsa simge göstermeden yalnızca bayat veri tazelenir.
      if (itemsRef.current.length > 0) {
        if (Date.now() - lastLoadedAtRef.current > CONVERSATIONS_REVALIDATE_MS) {
          void load({ silent: true });
        }
        return;
      }
      void load({ silent: false });
    }, [load])
  );

  // Uygulama arka plandan dönünce kaçırılan Realtime olayları sessizce telafi edilir.
  useEffect(() => {
    if (!user) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (
        state === 'active' &&
        itemsRef.current.length > 0 &&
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
