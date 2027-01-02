import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage } from '@/features/admin/api';
import {
  ACTIVE_LIST_LIMIT,
  ACTIVE_WINDOW_SECONDS,
  loadActiveUserCount,
  loadActiveUsersList,
} from './api';
import { LiveVisitorsContext, type LiveVisitorsContextValue } from './context';
import { ActiveVisitorsSheet } from './ActiveVisitorsSheet';
import { subscribeAdminLiveActivity } from './liveActivitySignal';
import type { ActiveUserRow } from './types';

/**
 * Yönetim alanının canlı aktif kullanıcı sağlayıcısı.
 *
 * Yük dengesi:
 *   * Sunucudaki `visitor_sessions` / `visitor_events` değişiklikleri
 *     `admin-live-activity` Realtime Broadcast sinyaliyle haber verilir; sinyal
 *     geldiğinde sayaç (panel kapalıysa) veya liste (panel açıksa) ~300 ms
 *     içinde tazelenir. Böylece başlık ve liste anlık güncellenir.
 *   * Yedek yoklama: sayaç ~15 sn'de bir, panel açıkken liste ~5 sn'de bir
 *     hafifçe tazelenir; Realtime bağlantısı koparsa veri yine güncel kalır.
 *   * Panel kapalıyken ağır liste RPC'si çağrılmaz; yalnızca hafif sayaç
 *     sorgusu çalışır.
 */
const COUNT_POLL_MS = 15_000;
const LIST_POLL_MS = 5_000;
const SIGNAL_DEBOUNCE_MS = 300;

export function LiveVisitorsProvider({ children }: PropsWithChildren) {
  const { has } = useAdmin();
  const canView = has('users.view');

  const [count, setCount] = useState<number | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [rows, setRows] = useState<ActiveUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);

  const countRequestId = useRef(0);
  const listRequestId = useRef(0);
  const panelOpenRef = useRef(false);
  const signalTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    panelOpenRef.current = panelOpen;
  }, [panelOpen]);

  const loadCount = useCallback(() => {
    if (!canView) return;
    const id = ++countRequestId.current;
    loadActiveUserCount(ACTIVE_WINDOW_SECONDS)
      .then((res) => {
        if (id !== countRequestId.current) return;
        setCount(Math.max(0, Number(res?.count) || 0));
      })
      .catch(() => {
        // Sayaç yalnızca yardımcı bilgi; geçici ağ hatasında önceki değeri koru.
      });
  }, [canView]);

  const loadList = useCallback((silent = false) => {
    if (!canView) return;
    const id = ++listRequestId.current;
    if (!silent) {
      setListLoading(true);
      setListError(null);
    }
    loadActiveUsersList(ACTIVE_WINDOW_SECONDS, ACTIVE_LIST_LIMIT)
      .then((res) => {
        if (id !== listRequestId.current) return;
        const nextRows = Array.isArray(res?.rows) ? res.rows : [];
        const nextTotal = Math.max(0, Number(res?.total) || nextRows.length);
        setRows(nextRows);
        setTotal(nextTotal);
        setCount(nextTotal);
        setGeneratedAt(res?.generated_at ?? new Date().toISOString());
        setListError(null);
        setListLoading(false);
      })
      .catch((caught) => {
        if (id !== listRequestId.current) return;
        setListError(adminErrorMessage(caught));
        setListLoading(false);
      });
  }, [canView]);

  useEffect(() => {
    if (!canView) return;

    let disposed = false;
    const tick = () => {
      if (disposed) return;
      if (AppState.currentState === 'active') loadCount();
    };

    tick();
    const timer = setInterval(tick, COUNT_POLL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loadCount();
        if (panelOpenRef.current) loadList(true);
      }
    });

    return () => {
      disposed = true;
      countRequestId.current += 1;
      listRequestId.current += 1;
      clearInterval(timer);
      subscription.remove();
    };
  }, [canView, loadCount, loadList]);

  // Sunucudan gelen anlık etkinlik sinyali: panel kapalıyken sayacı, açıkken
  // listeyi (ve sayacı) hemen tazeler. Kısa debounce ardışık sinyalleri birleştirir.
  useEffect(() => {
    if (!canView) return;
    const unsubscribe = subscribeAdminLiveActivity(() => {
      if (signalTimer.current) clearTimeout(signalTimer.current);
      signalTimer.current = setTimeout(() => {
        signalTimer.current = null;
        if (AppState.currentState !== 'active') return;
        if (panelOpenRef.current) loadList(true);
        else loadCount();
      }, SIGNAL_DEBOUNCE_MS);
    });
    return () => {
      unsubscribe();
      if (signalTimer.current) {
        clearTimeout(signalTimer.current);
        signalTimer.current = null;
      }
    };
  }, [canView, loadCount, loadList]);

  // Panel açıkken yedek yoklama (Realtime bağlantısı gecikirse/kesilirse).
  useEffect(() => {
    if (!canView || !panelOpen) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') loadList(true);
    }, LIST_POLL_MS);
    return () => clearInterval(timer);
  }, [canView, panelOpen, loadList]);

  const openPanel = useCallback(() => {
    panelOpenRef.current = true;
    setPanelOpen(true);
    loadList();
  }, [loadList]);

  const closePanel = useCallback(() => {
    panelOpenRef.current = false;
    setPanelOpen(false);
  }, []);

  const refresh = useCallback(() => {
    loadList();
    loadCount();
  }, [loadCount, loadList]);

  const value = useMemo<LiveVisitorsContextValue>(
    () => ({
      canView,
      count,
      panelOpen,
      rows,
      total,
      listLoading,
      listError,
      generatedAt,
      activeSeconds: ACTIVE_WINDOW_SECONDS,
      openPanel,
      closePanel,
      refresh,
    }),
    [
      canView,
      count,
      panelOpen,
      rows,
      total,
      listLoading,
      listError,
      generatedAt,
      openPanel,
      closePanel,
      refresh,
    ]
  );

  return (
    <LiveVisitorsContext.Provider value={value}>
      {children}
      <ActiveVisitorsSheet />
    </LiveVisitorsContext.Provider>
  );
}
