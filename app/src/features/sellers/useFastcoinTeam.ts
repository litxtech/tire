import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { adminErrorMessage } from '@/features/admin/api';
import {
  fetchSellerInbox,
  fetchSellerTotals,
  listAccessibleSellers,
  type SellerInboxEntry,
  type SellerInboxScope,
  type SellerTeamSeller,
} from './team';

/**
 * Fastcoin ekibi gelen kutusu kancaları: erişilebilir satıcı listesi (kısa
 * süreli önbellekli) ve satıcı sohbet listesi (arama, kapsam, sayfalama).
 * Erişimi olmayan normal kullanıcılarda liste boş kalır; hiçbir hata gösterilmez.
 */

interface SellerAccessEntry {
  at: number;
  sellers: SellerTeamSeller[];
}

const ACCESS_TTL_MS = 60_000;
const sellerAccessCache = new Map<string, SellerAccessEntry>();

/**
 * Erişilebilir satıcı listesi. `enabled` false iken hiç istek atılmaz; yönetim
 * ana ekranı gibi bu listeye her zaman ihtiyaç duymayan yüzeyler yetki yoksa
 * boş liste görür.
 */
export function useFastcoinSellers(enabled = true) {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [state, setState] = useState<{
    uid: string | null;
    sellers: SellerTeamSeller[];
    loading: boolean;
    error: string | null;
  }>(() => {
    const cached = enabled && uid ? sellerAccessCache.get(uid) : undefined;
    return {
      uid,
      sellers: cached?.sellers ?? [],
      loading: Boolean(enabled && uid && !cached),
      error: null,
    };
  });

  // Hesap değişince önceki hesabın satıcı erişimi gösterilmez.
  if (state.uid !== uid) {
    const cached = enabled && uid ? sellerAccessCache.get(uid) : undefined;
    setState({
      uid,
      sellers: cached?.sellers ?? [],
      loading: Boolean(enabled && uid && !cached),
      error: null,
    });
  }

  const requestRef = useRef(0);
  const load = useCallback(
    (force: boolean) => {
      if (!uid || !enabled) return;
      const cached = sellerAccessCache.get(uid);
      if (!force && cached && Date.now() - cached.at < ACCESS_TTL_MS) return;
      const requestId = ++requestRef.current;
      listAccessibleSellers()
        .then((sellers) => {
          if (requestRef.current !== requestId) return;
          sellerAccessCache.set(uid, { at: Date.now(), sellers });
          setState((prev) =>
            prev.uid === uid
              ? { uid, sellers, loading: false, error: null }
              : prev
          );
        })
        .catch((caught) => {
          if (requestRef.current !== requestId) return;
          setState((prev) =>
            prev.uid === uid
              ? {
                  uid,
                  sellers: sellerAccessCache.get(uid)?.sellers ?? prev.sellers,
                  loading: false,
                  error: adminErrorMessage(caught),
                }
              : prev
          );
        });
    },
    [uid, enabled]
  );

  // İlk yükleme ve süresi dolmuş önbellek tazelemesi (asenkron, efekt içinde
  // doğrudan durum yazılmaz).
  useEffect(() => {
    if (!uid || !enabled) return;
    load(false);
  }, [uid, enabled, load]);

  // Mesajlar sekmesine dönüldüğünde erişim listesi bayatsa arka planda tazelenir.
  useFocusEffect(
    useCallback(() => {
      load(false);
    }, [load])
  );

  const reload = useCallback(() => load(true), [load]);

  return {
    uid,
    sellers: enabled ? state.sellers : [],
    loading: state.loading,
    error: state.error,
    reload,
  };
}

interface InboxFeedState {
  key: string;
  items: SellerInboxEntry[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  hasMore: boolean;
  page: number;
}

export interface FastcoinInboxFeedOptions {
  sellers: SellerTeamSeller[];
  sellersLoading: boolean;
  scope?: SellerInboxScope;
  search?: string;
  pageSize?: number;
}

export function useFastcoinInboxFeed(options: FastcoinInboxFeedOptions) {
  const scope = options.scope ?? 'inbox';
  const search = (options.search ?? '').trim();
  const pageSize = options.pageSize ?? 25;
  const sellers = options.sellers;
  const sellersLoading = options.sellersLoading;
  const sellerKey = sellers
    .map((seller) => seller.id)
    .sort()
    .join(',');
  const feedKey = `${sellerKey}|${scope}|${search}`;
  const activeKey = sellersLoading ? '' : feedKey;
  const hasSellers = sellers.length > 0;

  const [state, setState] = useState<InboxFeedState>(() => ({
    key: '',
    items: [],
    loading: false,
    refreshing: false,
    error: null,
    hasMore: false,
    page: 0,
  }));

  // Ölçüt (satıcılar / kapsam / arama) değişince liste anında sıfırlanır.
  if (state.key !== activeKey) {
    setState({
      key: activeKey,
      items: [],
      loading: Boolean(activeKey) && hasSellers,
      refreshing: false,
      error: null,
      hasMore: false,
      page: 0,
    });
  }

  const sellersRef = useRef(sellers);
  useEffect(() => {
    sellersRef.current = sellers;
  }, [sellers]);
  const requestRef = useRef(0);

  const applyPage = useCallback(
    (result: { items: SellerInboxEntry[]; hasMore: boolean }, page: number, append: boolean) => {
      setState((prev) => {
        if (prev.key !== activeKey) return prev;
        let items = result.items;
        if (append) {
          const seen = new Set(prev.items.map((item) => `${item.sellerId}:${item.conversationId}`));
          items = [
            ...prev.items,
            ...result.items.filter((item) => !seen.has(`${item.sellerId}:${item.conversationId}`)),
          ];
        }
        return {
          ...prev,
          items,
          loading: false,
          refreshing: false,
          error: null,
          hasMore: result.hasMore,
          page,
        };
      });
    },
    [activeKey]
  );

  const applyError = useCallback(
    (caught: unknown) => {
      setState((prev) =>
        prev.key === activeKey
          ? { ...prev, loading: false, refreshing: false, error: adminErrorMessage(caught) }
          : prev
      );
    },
    [activeKey]
  );

  // Liste ilk kez veya ölçüt değişince yüklenir; yükleme bayrağı yukarıdaki
  // anahtar karşılaştırmasında zaten kuruldu.
  useEffect(() => {
    if (activeKey !== feedKey || !sellerKey) return undefined;
    let alive = true;
    const requestId = ++requestRef.current;
    fetchSellerInbox(sellersRef.current, {
      scope,
      search: search || null,
      limit: pageSize,
      offset: 0,
    })
      .then((result) => {
        if (!alive || requestRef.current !== requestId) return;
        applyPage(result, 0, false);
      })
      .catch((caught) => {
        if (!alive || requestRef.current !== requestId) return;
        applyError(caught);
      });
    return () => {
      alive = false;
    };
  }, [activeKey, feedKey, sellerKey, scope, search, pageSize, applyPage, applyError]);

  const reload = useCallback(
    (silent = false) => {
      if (!sellerKey) return Promise.resolve();
      const requestId = ++requestRef.current;
      if (!silent) {
        setState((prev) =>
          prev.key === activeKey ? { ...prev, refreshing: true, error: null } : prev
        );
      }
      return fetchSellerInbox(sellersRef.current, {
        scope,
        search: search || null,
        limit: pageSize,
        offset: 0,
      })
        .then((result) => {
          if (requestRef.current !== requestId) return;
          applyPage(result, 0, false);
        })
        .catch((caught) => {
          if (requestRef.current !== requestId) return;
          applyError(caught);
        });
    },
    [activeKey, sellerKey, scope, search, pageSize, applyPage, applyError]
  );

  const loadingMoreRef = useRef(false);
  const loadMore = useCallback(() => {
    if (!sellerKey || !state.hasMore || state.loading || state.refreshing || loadingMoreRef.current) {
      return;
    }
    const nextPage = state.page + 1;
    const requestId = ++requestRef.current;
    loadingMoreRef.current = true;
    fetchSellerInbox(sellersRef.current, {
      scope,
      search: search || null,
      limit: pageSize,
      offset: nextPage * pageSize,
    })
      .then((result) => {
        loadingMoreRef.current = false;
        if (requestRef.current !== requestId) return;
        applyPage(result, nextPage, true);
      })
      .catch((caught) => {
        loadingMoreRef.current = false;
        if (requestRef.current !== requestId) return;
        setState((prev) =>
          prev.key === activeKey ? { ...prev, error: adminErrorMessage(caught) } : prev
        );
      });
  }, [activeKey, sellerKey, state.hasMore, state.loading, state.refreshing, state.page, scope, search, pageSize, applyPage]);

  return {
    items: state.items,
    loading: state.loading || sellersLoading,
    refreshing: state.refreshing,
    error: state.error,
    hasMore: state.hasMore,
    reload,
    loadMore,
  };
}

export interface FastcoinTotalsState {
  unread: number;
  openOrders: number;
  reload: () => void;
}

/**
 * Fastcoin rozeti: satıcıların okunmamış mesaj ve açık sipariş toplamı.
 * Ekran odaktayken sessizce tazelenir; gelen mesaj doğrudan destek
 * ekranındaki Fastcoin sekmesinin uyarı sayacına düşer.
 */
export function useFastcoinTotals(
  sellers: SellerTeamSeller[],
  enabled: boolean,
  pollMs = 30_000
): FastcoinTotalsState {
  const key = sellers
    .map((seller) => seller.id)
    .sort()
    .join(',');
  const sellersRef = useRef(sellers);
  useEffect(() => {
    sellersRef.current = sellers;
  }, [sellers]);
  const [totals, setTotals] = useState({ unread: 0, openOrders: 0 });
  const requestRef = useRef(0);

  const reload = useCallback(() => {
    if (!enabled || !key) return;
    const requestId = ++requestRef.current;
    void fetchSellerTotals(sellersRef.current).then((next) => {
      if (requestRef.current !== requestId) return;
      setTotals(next);
    });
  }, [enabled, key]);

  useFastcoinFocusRefresh(reload, enabled && Boolean(key), pollMs);

  return { ...totals, reload };
}

/** Sekme/ekran odaklıyken gelen kutusunu sessizce tazeler ve periyodik yoklar. */
export function useFastcoinFocusRefresh(
  reload: (silent?: boolean) => unknown,
  enabled: boolean,
  pollMs = 20_000
) {
  const reloadRef = useRef(reload);
  useEffect(() => {
    reloadRef.current = reload;
  }, [reload]);
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;
      void reloadRef.current(true);
      if (pollMs <= 0) return undefined;
      const timer = setInterval(() => {
        if (AppState.currentState !== 'active') return;
        void reloadRef.current(true);
      }, pollMs);
      // Arka plandan dönüşte gelen kutusu bekletmeden tazeler.
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') void reloadRef.current(true);
      });
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
    }, [enabled, pollMs])
  );
}
