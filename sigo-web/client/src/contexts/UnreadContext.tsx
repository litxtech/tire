import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { listConversations, markMessagesDelivered } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useAuth } from './AuthContext';

interface UnreadValue {
  unread: number;
  refresh: () => Promise<void>;
}

const UnreadContext = createContext<UnreadValue | null>(null);

export function UnreadProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    if (!user) {
      setUnread(0);
      return;
    }
    try {
      const rows = await listConversations();
      setUnread(rows.reduce((sum, row) => sum + row.unreadCount, 0));
    } catch {
      // badge is best-effort
    }
  }, [user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!user) return undefined;
    let timer: number | null = null;
    const schedule = () => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = null;
        void refresh();
      }, 700);
    };
    const channel = supabase
      .channel(`web-conversations:${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const row = payload.new as { conversation_id?: string; sender_id?: string };
          if (row.conversation_id && row.sender_id !== user.id) {
            void markMessagesDelivered(row.conversation_id).catch(() => undefined);
          }
          schedule();
        },
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, schedule)
      .subscribe();

    const interval = window.setInterval(refresh, 45000);
    return () => {
      if (timer) window.clearTimeout(timer);
      window.clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [refresh, user]);

  const value = useMemo(() => ({ unread, refresh }), [unread, refresh]);
  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}

export function useUnread(): UnreadValue {
  const value = useContext(UnreadContext);
  if (!value) throw new Error('useUnread must be used within UnreadProvider');
  return value;
}
