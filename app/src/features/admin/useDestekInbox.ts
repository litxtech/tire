import { useCallback } from 'react';
import { useFastcoinFocusRefresh } from '@/features/sellers/useFastcoinTeam';
import { adminRpc, type SupportInboxRow, type SupportInboxStats } from './api';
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

export interface SupportInboxListState {
  rows: SupportInboxRow[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/**
 * Mesajlar sekmesinde normal sohbetlerin arasına karışan destek satırları
 * (destek talepleri + @sigo sohbetleri). Yetkisi olmayan kullanıcıda hiç istek
 * atılmaz; sekme odaktayken sessizce tazelenir.
 */
export function useSupportInboxList(
  enabled: boolean,
  pollMs = 20_000
): SupportInboxListState {
  const query = useAdminQuery(
    useCallback(
      () =>
        adminRpc<SupportInboxRow[] | null>('admin_support_inbox', {
          p_kind: 'all',
          p_scope: 'all',
          p_ticket_status: null,
          p_assigned_to_me: false,
          p_search: null,
          p_limit: 100,
          p_offset: 0,
        })
          .then((rows) => rows ?? [])
          .catch(() => [] as SupportInboxRow[]),
      []
    ),
    enabled
  );
  const { reload } = query;
  useFastcoinFocusRefresh(reload, enabled, pollMs);
  return {
    rows: query.data ?? [],
    // Odak/sessiz tazeleme sırasında tam ekran yükleme göstermemek için yalnız
    // ilk veri gelene kadar yükleniyor sayılır.
    loading: query.loading && query.data === null,
    error: query.error,
    reload,
  };
}
