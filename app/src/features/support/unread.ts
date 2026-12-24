import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { markNotificationsRead } from '@/features/notifications/api';
import { supabase } from '@/services/supabase';
import { realtimeTopic } from '@/services/realtimeTopic';

const SUPPORT_ENTITY = 'support_ticket';

/** Okunmamış destek yanıtı bildirimleri; profil simgesindeki noktayı besler. */
export async function countUnreadSupportReplies(): Promise<number> {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('entity_type', SUPPORT_ENTITY)
    .is('read_at', null);
  if (error) throw error;
  return count ?? 0;
}

/**
 * Destek yanıtı bildirimlerini okundu işaretler. Ticket verilirse yalnızca o
 * talebe ait bildirimler kapatılır; böylece nokta, kullanıcı yanıtı gerçekten
 * görüntülediğinde kalkar.
 */
export async function markSupportRepliesRead(ticketId?: string): Promise<void> {
  let query = supabase
    .from('notifications')
    .select('id')
    .eq('entity_type', SUPPORT_ENTITY)
    .is('read_at', null);
  if (ticketId) query = query.eq('entity_id', ticketId);
  const { data, error } = await query;
  if (error) throw error;
  const ids = ((data ?? []) as { id: string }[]).map((row) => row.id);
  if (ids.length === 0) return;
  await markNotificationsRead(ids);
}

/**
 * Profil üstündeki destek simgesi için okunmamış yanıt sayısı. Yanıt
 * geldiğinde Realtime ile, ekrana dönüldüğünde de odak yenilemesiyle tazelenir.
 */
export function useSupportUnread(enabled = true): number {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [count, setCount] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      setCount(await countUnreadSupportReplies());
    } catch {
      // Ağ hatasında mevcut nokta korunur.
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      if (!enabled || !userId) return;
      void refresh();
      const schedule = () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void refresh(), 400);
      };
      const channel = supabase
        .channel(realtimeTopic(`support-unread:${userId}`))
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications' },
          (payload) => {
            const row = payload.new as { user_id?: string } | null;
            if (row?.user_id && row.user_id !== userId) return;
            schedule();
          }
        )
        .subscribe();
      return () => {
        if (timer.current) clearTimeout(timer.current);
        void supabase.removeChannel(channel);
      };
    }, [enabled, refresh, userId])
  );

  return enabled && userId ? count : 0;
}
