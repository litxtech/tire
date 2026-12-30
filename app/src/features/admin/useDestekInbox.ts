import { useCallback } from 'react';
import { useFastcoinFocusRefresh } from '@/features/sellers/useFastcoinTeam';
import { adminRpc, type SupportInboxStats } from './api';
import { useAdminQuery } from './hooks';

export interface DestekWaitingState {
  /** Yanıt bekleyen @sigo sohbeti + cevap bekleyen destek talebi toplamı. */
  waiting: number;
  /** Sohbetlerde biriken okunmamış kullanıcı mesajı. */
  unread: number;
  reload: () => void;
}

/**
 * Mesajlar sekmesindeki "Destek" düğmesinin sayaçları (yalnızca yönetici
 * hesapları; yetki yoksa istek hiç atılmaz). Destek kutusu yönetim panelinden
 * kaldırılıp uygulama içine taşındı; sayaç sekmeye girildikçe sessizce tazelenir
 * ve açıkken 30 saniyede bir yoklanır (Fastcoin rozetiyle aynı düzen).
 */
export function useDestekWaiting(enabled: boolean, pollMs = 30_000): DestekWaitingState {
  const query = useAdminQuery(
    useCallback(
      () => adminRpc<SupportInboxStats>('admin_support_inbox_stats').catch(() => null),
      []
    ),
    enabled
  );
  const { reload } = query;
  useFastcoinFocusRefresh(reload, enabled, pollMs);
  return {
    waiting: (query.data?.waiting_threads ?? 0) + (query.data?.tickets_waiting ?? 0),
    unread: query.data?.unread ?? 0,
    reload,
  };
}
