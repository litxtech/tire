import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { callErrorMessage } from '@/features/calls/api';
import { useCall } from '@/features/calls/CallContext';
import { fetchCoinWallet } from '@/features/coins/api';
import { CoinBalanceChip } from '@/features/coins/components/CoinBalanceChip';
import { CoinPurchaseSheet } from '@/features/coins/components/CoinPurchaseSheet';
import type { CoinWallet } from '@/features/coins/types';
import { publishCoinWallet, subscribeCoinWallet } from '@/features/coins/walletStore';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import {
  fetchCountryUserCounts,
  fetchDiscoverCountryOrder,
  fetchDiscoverPageBase,
  hydrateDiscoverUsers,
} from '@/features/discover/api';
import { useHiddenDiscoverUsers } from '@/features/discover/adminHiddenUsers';
import {
  discoverCacheKey,
  DISCOVER_REVALIDATE_MS,
  isDiscoverCacheFresh,
  readDiscoverCache,
  subscribeDiscoverCover,
  updateDiscoverCache,
  writeDiscoverCache,
} from '@/features/discover/cache';
import {
  DiscoverAdminSheet,
  HiddenDiscoverUsersSheet,
} from '@/features/discover/components/DiscoverAdminSheet';
import { DISCOVER_CARD_ASPECT, DiscoverCard } from '@/features/discover/components/DiscoverCard';
import { DiscoverFiltersModal } from '@/features/discover/components/DiscoverFiltersModal';
import { subscribeDiscoverScrollToTop } from '@/features/discover/scrollToTop';
import { consumeDiscoverDirty, subscribeDiscoverRefresh } from '@/features/discover/refreshFlag';
import {
  DISCOVER_PAGE_SIZE,
  MAX_PRICE_PER_MINUTE,
  MIN_PRICE_PER_MINUTE,
} from '@/features/discover/constants';
import type {
  DiscoverCursor,
  DiscoverFilters,
  DiscoverPaginationMode,
  DiscoverUser,
} from '@/features/discover/types';
import { useFeedAdminAccess } from '@/features/feed/adminAccess';
import { DiscoverFeedPane } from '@/features/feed/components/DiscoverFeedPane';
import { useFeature } from '@/features/featureControls';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import { useUserPreview } from '@/features/profile/UserPreviewProvider';
import { STAR_GOLD } from '@/features/star/api';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useCountryNewPosts } from '@/features/worldClock/useCountryNewPosts';
import { loadVipStatus, useVipStatusState } from '@/features/vip/statusStore';
import { VIP_COLORS } from '@/features/vip/vipTheme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';

const SIGO_LOGO = require('../../../assets/images/sigo-logo.png');

const DEFAULT_FILTERS: DiscoverFilters = {  countryCodes: [],
  onlineOnly: false,
  minPrice: MIN_PRICE_PER_MINUTE,
  maxPrice: MAX_PRICE_PER_MINUTE,
  search: '',
  languageCodes: [],
  minAge: null,
  maxAge: null,
  videoReady: false,
};

// Yönetici sırası yüklenemezse kullanılacak varsayılan ülke çipi sırası.
const DEFAULT_COUNTRY_ORDER = ['VE', 'CO', 'MA', 'EG', 'PH', 'TR'];

// Liste sekmesi verisi sekmeye her dönüşte değil, bayatladığında sessizce tazelenir.
const COUNTRY_COUNTS_TTL = 5 * 60_000;
const DISCOVER_FILTERS_KEY = 'sigo.discover.filters.v1';

let countryCountsCache: { at: number; rows: { code: string; count: number }[] } | null = null;
let countryOrderCache: { at: number; order: string[] } | null = null;

/** Sunucudan gelen güncel çağrı/rozet bilgisini mevcut satırlara işler. */
function mergeHydratedUsers(prev: DiscoverUser[], hydrated: DiscoverUser[]): DiscoverUser[] {
  if (hydrated.length === 0) return prev;
  const byId = new Map(hydrated.map((user) => [user.id, user]));
  return prev.map((user) => {
    const next = byId.get(user.id);
    if (!next) return user;
    return {
      ...user,
      inCall: next.inCall,
      identityVerified: next.identityVerified,
      identityGender: next.identityGender,
    };
  });
}

function clampPrice(value: unknown, fallback: number, min: number, max: number): number {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(Math.max(numeric, min), max);
}

interface DiscoverRowProps {
  item: DiscoverUser[];
  adminEnabled: boolean;
  onOpen: (user: DiscoverUser) => void;
  onCall: (user: DiscoverUser) => void;
  onReport: (user: DiscoverUser) => void;
  onAdmin: (user: DiscoverUser) => void;
}

function DiscoverRow({ item, adminEnabled, onOpen, onCall, onReport, onAdmin }: DiscoverRowProps) {
  const { t } = useI18n();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md }}>
      {item.map((user) => (
        <DiscoverCard
          key={user.id}
          user={user}
          onPress={() => onOpen(user)}
          onCall={() => onCall(user)}
          onReport={() => onReport(user)}
          onAdmin={adminEnabled ? () => onAdmin(user) : undefined}
        />
      ))}
      {item.length === 1 ? (
        <View
          style={{
            flex: 1,
            minHeight: 180,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: colors.borderStrong,
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            padding: spacing.md,
          }}
        >
          <Ionicons name="sparkles-outline" size={20} color={colors.muted} />
          <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
            {t('discover.paneEnd')}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

function DiscoverSkeleton() {
  return (
    <View style={{ gap: spacing.md, paddingVertical: spacing.xs }}>
      {[0, 1, 2].map((row) => (
        <View key={row} style={{ flexDirection: 'row', gap: spacing.md }}>
          {[0, 1].map((column) => (
            <View
              key={column}
              style={{ flex: 1, aspectRatio: DISCOVER_CARD_ASPECT, borderRadius: radius.lg, backgroundColor: colors.surface }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export default function ExploreScreen() {
  const { t, language } = useI18n();
  const { mode } = useTheme();
  const router = useRouter();
  const { openUserPreview } = useUserPreview();
  const { user, loading: authLoading } = useAuth();
  const { startCall } = useCall();
  const discoverUserId = user?.id ?? null;
  const feedAdminAccess = useFeedAdminAccess(discoverUserId);
  const {
    entries: hiddenDiscoverUsers,
    hiddenIds: hiddenDiscoverUserIds,
    hideUser: hideDiscoverUserLocal,
    restoreUser: restoreDiscoverUserLocal,
    restoreAll: restoreAllDiscoverUsersLocal,
  } = useHiddenDiscoverUsers(discoverUserId);
  const [adminDiscoverTarget, setAdminDiscoverTarget] = useState<DiscoverUser | null>(null);
  const [hiddenDiscoverOpen, setHiddenDiscoverOpen] = useState(false);
  const [adminDiscoverNotice, setAdminDiscoverNotice] = useState<string | null>(null);
  const { snapshot: vipSnapshot } = useVipStatusState();
  const isVip = Boolean(vipSnapshot?.isVip);
  const feedTabOn = useFeature('discover.tab_feed');
  const listTabOn = useFeature('discover.tab_list');
  const coinChipOn = useFeature('discover.coin_chip');
  const starOn = useFeature('discover.star');
  const createPostOn = useFeature('discover.create_post');
  const wealthOn = useFeature('discover.wealth');
  const giftsOn = useFeature('discover.gifts');
  const notificationsOn = useFeature('tab.notifications');
  const { unread: notificationsUnread } = useNotifications();
  const {
    count: countryNewCount,
    refresh: refreshCountryNewPosts,
    markSeen: markCountryNewSeen,
  } = useCountryNewPosts(user?.id ?? null);
  const filtersButtonOn = useFeature('discover.filters_button');
  const searchOn = useFeature('discover.search');
  const countryChipsOn = useFeature('discover.country_chips');
  const onlineFilterOn = useFeature('discover.online_filter');
  const priceFilterOn = useFeature('discover.price_filter');
  const vipFiltersOn = useFeature('discover.vip_filters');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [searchFocusTick, setSearchFocusTick] = useState(0);
  const searchInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [filters, setFilters] = useState<DiscoverFilters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [coinWallet, setCoinWallet] = useState<CoinWallet | null>(null);
  const [coinSheetOpen, setCoinSheetOpen] = useState(false);
  const closeCoinSheet = useCallback(() => setCoinSheetOpen(false), []);

  // Uygulama açılışı doğrudan kullanıcı listesiyle karşılanır; akış ikinci sekmede.
  const [viewMode, setViewMode] = useState<'feed' | 'list'>('list');

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (viewMode === 'feed' && !feedTabOn && listTabOn) setViewMode('list');
    else if (viewMode === 'list' && !listTabOn && feedTabOn) setViewMode('feed');
  }, [viewMode, feedTabOn, listTabOn]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (viewMode !== 'list' || searchFocusTick === 0) return;
    const timer = setTimeout(() => searchInputRef.current?.focus(), 100);
    return () => clearTimeout(timer);
  }, [viewMode, searchFocusTick]);

  const handleOpenSearch = useCallback(() => {
    setViewMode('list');
    setSearchFocusTick((tick) => tick + 1);
  }, []);

  const [users, setUsers] = useState<DiscoverUser[]>([]);
  useEffect(
    () =>
      subscribeDiscoverCover((patch) => {
        setUsers((prev) =>
          prev.map((entry) =>
            entry.id === patch.userId ? { ...entry, coverUrl: patch.coverUrl } : entry
          )
        );
      }),
    []
  );
  const [loading, setLoading] = useState(true);
  const [revalidating, setRevalidating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [moreError, setMoreError] = useState<TranslationKey | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [cursor, setCursor] = useState<DiscoverCursor | null>(null);
  const [paginationMode, setPaginationMode] = useState<DiscoverPaginationMode>('offset');
  const [filtersReady, setFiltersReady] = useState(false);
  const [countryCounts, setCountryCounts] = useState<{ code: string; count: number }[]>(
    () => countryCountsCache?.rows ?? []
  );
  const [countryOrder, setCountryOrder] = useState<string[]>(
    () => countryOrderCache?.order ?? DEFAULT_COUNTRY_ORDER
  );

  const requestRef = useRef(0);
  const usersRef = useRef<DiscoverUser[]>([]);
  const firstFocusRef = useRef(true);
  const loadingMoreRef = useRef(false);
  const lastLoadedAtRef = useRef(0);
  const listRef = useRef<FlatList<DiscoverUser[]>>(null);

  useEffect(
    () =>
      subscribeDiscoverScrollToTop(() => {
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
      }),
    []
  );
  const [scrollY] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!adminDiscoverNotice) return;
    const timer = setTimeout(() => setAdminDiscoverNotice(null), 2600);
    return () => clearTimeout(timer);
  }, [adminDiscoverNotice]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(timer);
  }, [search]);

  // Son kullanılan temel filtreleri hatırla; arama ve VIP alanları oturuma özel kalır.
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(DISCOVER_FILTERS_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as Partial<DiscoverFilters>;
        const minPrice = clampPrice(parsed.minPrice, MIN_PRICE_PER_MINUTE, MIN_PRICE_PER_MINUTE, MAX_PRICE_PER_MINUTE);
        const maxPrice = clampPrice(parsed.maxPrice, MAX_PRICE_PER_MINUTE, MIN_PRICE_PER_MINUTE, MAX_PRICE_PER_MINUTE);
        const validRange = minPrice <= maxPrice;
        setFilters((prev) => ({
          ...prev,
          countryCodes: Array.isArray(parsed.countryCodes)
            ? parsed.countryCodes.filter((code): code is string => typeof code === 'string')
            : prev.countryCodes,
          onlineOnly: parsed.onlineOnly === true,
          minPrice: validRange ? minPrice : prev.minPrice,
          maxPrice: validRange ? maxPrice : prev.maxPrice,
        }));
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setFiltersReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!filtersReady) return;
    const stored = {
      countryCodes: filters.countryCodes,
      onlineOnly: filters.onlineOnly,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
    };
    void AsyncStorage.setItem(DISCOVER_FILTERS_KEY, JSON.stringify(stored)).catch(() => undefined);
  }, [filtersReady, filters.countryCodes, filters.onlineOnly, filters.minPrice, filters.maxPrice]);

  const loadCountryCounts = useCallback(async () => {
    const countsFresh = countryCountsCache && Date.now() - countryCountsCache.at < COUNTRY_COUNTS_TTL;
    const orderFresh = countryOrderCache && Date.now() - countryOrderCache.at < COUNTRY_COUNTS_TTL;
    if (countsFresh && orderFresh) return;
    const [countsResult, orderResult] = await Promise.allSettled([
      countsFresh ? Promise.resolve(null) : fetchCountryUserCounts(),
      orderFresh ? Promise.resolve(null) : fetchDiscoverCountryOrder(),
    ]);
    if (countsResult.status === 'fulfilled' && countsResult.value) {
      const mapped = countsResult.value.map((row) => ({
        code: row.countryCode.toUpperCase(),
        count: row.userCount,
      }));
      countryCountsCache = { at: Date.now(), rows: mapped };
      setCountryCounts(mapped);
    }
    if (orderResult.status === 'fulfilled' && orderResult.value) {
      countryOrderCache = { at: Date.now(), order: orderResult.value };
      setCountryOrder(orderResult.value);
    }
  }, []);

  const refreshCoinWallet = useCallback(async () => {
    try {
      const next = await fetchCoinWallet();
      publishCoinWallet(next);
      setCoinWallet(next);
    } catch {
      // Bakiye okunamazsa düğme son değeriyle kalır.
    }
  }, []);

  // Satın alma veya harcama sonrası bakiye paylaşılan anlık görüntüden gelir.
  useEffect(() => {
    if (!user) return;
    return subscribeCoinWallet((next) => {
      if (next.userId === user.id) setCoinWallet(next);
    });
  }, [user]);

  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  const queryKey = useMemo(
    () => discoverCacheKey(filters, debouncedSearch),
    [filters, debouncedSearch]
  );

  // Sorgu değişince aynı listede aşağıda kalınmasın.
  const previousQueryKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (previousQueryKeyRef.current === null) {
      previousQueryKeyRef.current = queryKey;
      return;
    }
    if (previousQueryKeyRef.current === queryKey) return;
    previousQueryKeyRef.current = queryKey;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    scrollY.setValue(0);
  }, [queryKey, scrollY]);

  // Önbellek isabetinde liste ilk karede çizilsin diye durum senkron uygulanır.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (authLoading || !user || !filtersReady) return;

    let active = true;
    const requestId = ++requestRef.current;
    const query = { ...filters, search: debouncedSearch };
    const cached = readDiscoverCache(queryKey);
    setMoreError(null);

    if (cached) {
      // Önbellekteki ilk sayfa anında çizilir; bayatsa arka planda tazelenir.
      setUsers(cached.users);
      usersRef.current = cached.users;
      setCursor(cached.cursor);
      setPaginationMode(cached.mode);
      setHasMore(cached.hasMore);
      setError(null);
      setLoading(false);
      lastLoadedAtRef.current = cached.loadedAt;
      if (isDiscoverCacheFresh(cached)) {
        setRevalidating(false);
        return () => {
          active = false;
        };
      }
      setRevalidating(true);
    } else {
      setLoading(true);
      setRevalidating(false);
      setUsers([]);
      usersRef.current = [];
      setCursor(null);
      setPaginationMode('offset');
      setHasMore(false);
      setError(null);
    }

    fetchDiscoverPageBase(query, DISCOVER_PAGE_SIZE, null, 0)
      .then((page) => {
        if (!active || requestId !== requestRef.current) return;
        const hasMoreNext = page.rawCount === DISCOVER_PAGE_SIZE;
        const loadedAt = Date.now();
        setUsers(page.users);
        usersRef.current = page.users;
        setCursor(page.nextCursor);
        setPaginationMode(page.mode);
        setHasMore(hasMoreNext);
        setError(null);
        lastLoadedAtRef.current = loadedAt;
        writeDiscoverCache(queryKey, {
          users: page.users,
          cursor: page.nextCursor,
          mode: page.mode,
          hasMore: hasMoreNext,
          loadedAt,
        });
        if (page.users.length > 0) {
          hydrateDiscoverUsers(page.users)
            .then((hydrated) => {
              if (!active || requestId !== requestRef.current) return;
              setUsers((prev) => mergeHydratedUsers(prev, hydrated));
              updateDiscoverCache(queryKey, (entry) => ({
                ...entry,
                users: mergeHydratedUsers(entry.users, hydrated),
              }));
            })
            .catch(() => undefined);
        }
      })
      .catch((err) => {
        if (!active || requestId !== requestRef.current) return;
        if (!cached) {
          setUsers([]);
          usersRef.current = [];
          setHasMore(false);
          setError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
        }
      })
      .finally(() => {
        if (active && requestId === requestRef.current) {
          setLoading(false);
          setRevalidating(false);
        }
      });

    return () => {
      active = false;
    };
  }, [authLoading, user, filtersReady, filters, debouncedSearch, queryKey]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const handleRefresh = useCallback(async () => {
    if (!user) return;
    const requestId = ++requestRef.current;
    const query = { ...filters, search: debouncedSearch };
    setRefreshing(true);
    setMoreError(null);
    try {
      const page = await fetchDiscoverPageBase(query, DISCOVER_PAGE_SIZE, null, 0);
      if (requestId !== requestRef.current) return;
      const hasMoreNext = page.rawCount === DISCOVER_PAGE_SIZE;
      const loadedAt = Date.now();
      setUsers(page.users);
      setCursor(page.nextCursor);
      setPaginationMode(page.mode);
      setHasMore(hasMoreNext);
      setError(null);
      lastLoadedAtRef.current = loadedAt;
      writeDiscoverCache(queryKey, {
        users: page.users,
        cursor: page.nextCursor,
        mode: page.mode,
        hasMore: hasMoreNext,
        loadedAt,
      });
      if (page.users.length > 0) {
        hydrateDiscoverUsers(page.users)
          .then((hydrated) => {
            if (requestId !== requestRef.current) return;
            setUsers((prev) => mergeHydratedUsers(prev, hydrated));
            updateDiscoverCache(queryKey, (entry) => ({
              ...entry,
              users: mergeHydratedUsers(entry.users, hydrated),
            }));
          })
          .catch(() => undefined);
      }
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      if (requestId === requestRef.current) setRefreshing(false);
    }
  }, [user, filters, debouncedSearch, queryKey]);

  // Sekmeye dönüşte simge göstermeden tazeler; hata olursa eldeki liste korunur.
  const silentRefresh = useCallback(async (force = false) => {
    if (!user || !filtersReady) return;
    const requestId = ++requestRef.current;
    const query = { ...filters, search: debouncedSearch };
    try {
      const page = await fetchDiscoverPageBase(query, DISCOVER_PAGE_SIZE, null, 0);
      if (requestId !== requestRef.current) return;
      // Kullanıcı sayfaları ilerletmişse ilk sayfayı değiştirip listeyi kısaltma.
      // Görünürlük değiştiyse eski listeyi tamamen yenisiyle değiştir.
      if (!force && usersRef.current.length > DISCOVER_PAGE_SIZE) return;
      if (force) {
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
        scrollY.setValue(0);
      }
      const hasMoreNext = page.rawCount === DISCOVER_PAGE_SIZE;
      const loadedAt = Date.now();
      setUsers(page.users);
      setCursor(page.nextCursor);
      setPaginationMode(page.mode);
      setHasMore(hasMoreNext);
      setError(null);
      lastLoadedAtRef.current = loadedAt;
      writeDiscoverCache(queryKey, {
        users: page.users,
        cursor: page.nextCursor,
        mode: page.mode,
        hasMore: hasMoreNext,
        loadedAt,
      });
      if (page.users.length > 0) {
        void hydrateDiscoverUsers(page.users)
          .then((hydrated) => {
            if (requestId !== requestRef.current) return;
            setUsers((prev) => mergeHydratedUsers(prev, hydrated));
            updateDiscoverCache(queryKey, (entry) => ({
              ...entry,
              users: mergeHydratedUsers(entry.users, hydrated),
            }));
          })
          .catch(() => undefined);
      }
    } catch {
      // Sessiz tazeleme başarısızsa ekrandaki liste bozulmaz.
    }
  }, [user, filtersReady, filters, debouncedSearch, queryKey, scrollY]);

  const handleLoadMore = useCallback(async () => {
    if (
      !user ||
      !filtersReady ||
      loading ||
      revalidating ||
      loadingMoreRef.current ||
      refreshing ||
      !hasMore
    ) {
      return;
    }
    loadingMoreRef.current = true;
    const requestId = requestRef.current;
    setLoadingMore(true);
    setMoreError(null);
    const query = { ...filters, search: debouncedSearch };
    const offset = usersRef.current.length;
    const pageCursor = paginationMode === 'cursor' ? cursor : null;
    try {
      const page = await fetchDiscoverPageBase(query, DISCOVER_PAGE_SIZE, pageCursor, offset);
      if (requestId !== requestRef.current) return;
      setUsers((prev) => {
        const existing = new Set(prev.map((entry) => entry.id));
        return [...prev, ...page.users.filter((entry) => !existing.has(entry.id))];
      });
      setCursor(page.nextCursor);
      setPaginationMode(page.mode);
      setHasMore(page.rawCount === DISCOVER_PAGE_SIZE);
      lastLoadedAtRef.current = Date.now();
      if (page.users.length > 0) {
        void hydrateDiscoverUsers(page.users)
          .then((hydrated) => {
            if (requestId !== requestRef.current) return;
            setUsers((prev) => mergeHydratedUsers(prev, hydrated));
            updateDiscoverCache(queryKey, (entry) => ({
              ...entry,
              users: mergeHydratedUsers(entry.users, hydrated),
            }));
          })
          .catch(() => undefined);
      }
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setMoreError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [
    user,
    filtersReady,
    loading,
    revalidating,
    refreshing,
    hasMore,
    filters,
    debouncedSearch,
    paginationMode,
    cursor,
    queryKey,
  ]);

  const silentRefreshRef = useRef(silentRefresh);
  useEffect(() => {
    silentRefreshRef.current = silentRefresh;
  }, [silentRefresh]);

  // Cinsiyet değişimi gibi görünürlük güncellemelerinde açık liste bekletilmeden tazelenir.
  useEffect(() => {
    if (!user || !filtersReady) return;
    return subscribeDiscoverRefresh(() => {
      consumeDiscoverDirty();
      void silentRefreshRef.current(true);
    });
  }, [user, filtersReady]);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      // Ülke sayıları ilk ekranı bekletmesin; keşif akışı önce yüklenir.
      const countryTimer = setTimeout(() => {
        void loadCountryCounts();
      }, 700);
      void refreshCountryNewPosts();
      void loadVipStatus();
      void refreshCoinWallet();
      const dirty = consumeDiscoverDirty();
      if (firstFocusRef.current) {
        firstFocusRef.current = false;
        return () => clearTimeout(countryTimer);
      }
      // Yeni veri varsa çekme göstergesi olmadan arka planda yenilenir.
      if (dirty) {
        void silentRefreshRef.current(true);
      } else if (Date.now() - lastLoadedAtRef.current > DISCOVER_REVALIDATE_MS) {
        void silentRefreshRef.current();
      }
      return () => clearTimeout(countryTimer);
    }, [user, loadCountryCounts, refreshCoinWallet, refreshCountryNewPosts])
  );

  const handleOpenProfile = useCallback(
    (target: DiscoverUser) => {
      openUserPreview({
        id: target.id,
        username: target.username,
        firstName: target.firstName,
        lastName: target.lastName,
        avatarUrl: target.avatarUrl,
        bio: target.bio,
        countryCode: target.countryCode,
        identityVerified: target.identityVerified,
        identityGender: target.identityGender ?? null,
        pricePerMinute: target.pricePerMinute,
        isVip: target.isVip,
        isOnline: target.isOnline,
        lastSeenAt: target.lastSeenAt,
        inCall: target.inCall,
      });
    },
    [openUserPreview]
  );

  const handleCall = useCallback(
    (target: DiscoverUser) => {
      startCall(target.id).catch((error) => {
        Alert.alert(t('calls.errorTitle'), t(callErrorMessage(error)));
      });
    },
    [startCall, t]
  );

  const handleReport = useCallback(
    (target: DiscoverUser) => {
      router.push({ pathname: '/report/[userId]', params: { userId: target.id } });
    },
    [router]
  );

  const handleAdminDiscoverOpen = useCallback((target: DiscoverUser) => {
    setAdminDiscoverTarget(target);
  }, []);

  const handleAdminDiscoverLocalHide = useCallback(
    (target: DiscoverUser) => {
      hideDiscoverUserLocal(target);
      setAdminDiscoverNotice('Profil sadece senden gizlendi.');
    },
    [hideDiscoverUserLocal]
  );

  const handleAdminDiscoverGlobalHidden = useCallback(
    (targetId: string) => {
      setUsers((prev) => {
        const next = prev.filter((entry) => entry.id !== targetId);
        usersRef.current = next;
        return next;
      });
      updateDiscoverCache(queryKey, (entry) => ({
        ...entry,
        users: entry.users.filter((candidate) => candidate.id !== targetId),
      }));
      setAdminDiscoverTarget(null);
      setAdminDiscoverNotice('Profil herkesten gizlendi.');
    },
    [queryKey]
  );

  const countryRail = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of countryCounts) counts.set(row.code, row.count);
    const orderRank = new Map<string, number>();
    countryOrder.forEach((code, index) => orderRank.set(code, index));
    for (const code of countryOrder) {
      if (!counts.has(code)) counts.set(code, 0);
    }
    const entries: { country: NonNullable<ReturnType<typeof getCountry>>; count: number }[] = [];
    counts.forEach((count, code) => {
      const country = getCountry(code);
      if (country) entries.push({ country, count });
    });
    entries.sort((a, b) => {
      const rankA = orderRank.get(a.country.code) ?? countryOrder.length;
      const rankB = orderRank.get(b.country.code) ?? countryOrder.length;
      return (
        rankA - rankB ||
        b.count - a.count ||
        a.country.code.localeCompare(b.country.code)
      );
    });
    return entries;
  }, [countryCounts, countryOrder]);

  const rows = useMemo(() => {
    const visibleUsers = users.filter((entry) => !hiddenDiscoverUserIds.has(entry.id));
    const grouped: DiscoverUser[][] = [];
    for (let index = 0; index < visibleUsers.length; index += 2) {
      grouped.push(visibleUsers.slice(index, index + 2));
    }
    return grouped;
  }, [users, hiddenDiscoverUserIds]);

  const activeFilterCount =
    filters.countryCodes.length +
    (filters.onlineOnly ? 1 : 0) +
    (filters.minPrice !== MIN_PRICE_PER_MINUTE || filters.maxPrice !== MAX_PRICE_PER_MINUTE ? 1 : 0) +
    (isVip
      ? filters.languageCodes.length +
        (filters.minAge !== null || filters.maxAge !== null ? 1 : 0) +
        (filters.videoReady ? 1 : 0)
      : 0);

  const modalFilters = useMemo(
    () => ({ ...filters, search: debouncedSearch }),
    [filters, debouncedSearch]
  );

  const handleApplyFilters = (next: DiscoverFilters) => {
    // Aramayı modal açıkken yazılan değerle koru.
    setFilters({ ...next, search: '' });
    setFiltersOpen(false);
  };

  const handleClearFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  const handleClearCountry = () => {
    setFilters((prev) => ({ ...prev, countryCodes: [] }));
  };

  const handleToggleCountry = (code: string) => {
    setFilters((prev) => ({
      ...prev,
      countryCodes: prev.countryCodes.includes(code)
        ? prev.countryCodes.filter((entry) => entry !== code)
        : [...prev.countryCodes, code],
    }));
  };

  // Liste sekmesinde kontrol çubuğu akış dışında (absolute) tutulur; akışta
  // yalnızca kendi yüksekliği kadar boş yer tutar. Başlık kaldırıldığı için
  // çubuk en baştan yapışık konumunda durur ve kaydırma başladığında alt
  // kenarı belirginleşir.
  const [barHeight, setBarHeight] = useState(128);
  // Android'de arama kutusu ve ülke çipleri kaydırmayla birlikte kademeli
  // katlanır: yapışkan çubukta yalnızca marka/sekmeler satırları kalır, geri
  // kalan filtre satırları listenin başlığı olarak akışta yukarı kayar.
  const collapseFiltersOnScroll = Platform.OS === 'android';
  const [topBarHeight, setTopBarHeight] = useState(104);

  const barEdgeOpacity = useMemo(
    () =>
      scrollY.interpolate({
        inputRange: [0, 24],
        outputRange: [0, 1],
        extrapolate: 'clamp',
      }),
    [scrollY]
  );
  // VirtualizedList, native driver'lı (__isNative) onScroll işleyicisini kabul
  // etmez (RN 0.88'de Animated.FlatList ile bile invariant hatası veriyor).
  // JS sürücülü düz işleyici hem bu hatayı önler hem de çubuğun alt kenarını sürer.
  const handleListScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.setValue(event.nativeEvent.contentOffset.y);
    },
    [scrollY]
  );

  // Feed'dan geri dönüldüğünde liste baştan görünür; kenar çizgisi açık kalmasın.
  useEffect(() => {
    if (viewMode === 'list') scrollY.setValue(0);
  }, [viewMode, scrollY]);

  if (authLoading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
        <AppText variant="caption" color={colors.muted}>
          {t('common.loading')}
        </AppText>
      </Screen>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  const renderCoinChip = () =>
    coinChipOn ? (
      <CoinBalanceChip
        coins={coinWallet?.totalCoins ?? null}
        onPress={() => setCoinSheetOpen(true)}
      />
    ) : null;

  // SIGO STAR kartları akıştan kaldırıldı; giriş noktası başlıktaki düğme.
  const renderStarAction = () =>
    starOn ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('star.featured.title')}
      hitSlop={8}
      onPress={() => router.push('/star')}
      style={styles.iconButtonQuiet}
    >
      <Ionicons name="star" size={19} color={STAR_GOLD} />
    </Pressable>
    ) : null;

  // Marka satırı her iki görünümde de aynı yerde durur: solda logo, sağda kısayollar.
  const renderBrand = () => (
    <View style={styles.brandRow}>
      {/* Açık zeminde koyu, koyu zeminde beyaz logo; her temada tok görünür. */}
      <Image
        source={SIGO_LOGO}
        style={styles.brandLogo}
        contentFit="contain"
        tintColor={mode === 'dark' ? '#FFFFFF' : colors.text}
      />
    </View>
  );

  // Başlık düğmeleri tek boyutta (40×40) durur; coin çipi de aynı yükseklikte
  // olduğundan üst çubuk tek çizgide hizalanır.
  const renderQuickActions = () => (
    <View style={styles.actionGroup}>
      {viewMode === 'feed' && createPostOn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('feed.create')}
          hitSlop={8}
          onPress={() => router.push('/feed/new')}
          style={styles.iconButton}
        >
          <Ionicons name="add" size={21} color={colors.onPrimary} />
        </Pressable>
      ) : null}
      {wealthOn ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('wealth.title')}
        hitSlop={8}
        onPress={() => router.push('/wealth')}
        style={styles.iconButtonQuiet}
      >
        <Ionicons name="trophy-outline" size={19} color={colors.text} />
      </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          countryNewCount > 0
            ? `${t('worldClock.title')} · ${t('worldClock.newBadge', { count: countryNewCount })}`
            : t('worldClock.title')
        }
        hitSlop={8}
        onPress={() => {
          markCountryNewSeen();
          router.push('/world-clock');
        }}
        style={[styles.iconButtonQuiet, { backgroundColor: colors.accentSoft }]}
      >
        <Ionicons name="earth-outline" size={20} color={colors.accent} />
        {countryNewCount > 0 ? (
          <View style={styles.countryNewBadge}>
            <AppText
              color="#FFFFFF"
              style={styles.countryNewBadgeText}
              numberOfLines={1}
            >
              {countryNewCount > 99 ? '99+' : countryNewCount}
            </AppText>
          </View>
        ) : null}
      </Pressable>
      {giftsOn ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('wealth.tab.gifts')}
        hitSlop={8}
        onPress={() => router.push({ pathname: '/wealth', params: { tab: 'gifts' } })}
        style={styles.iconButtonQuiet}
      >
        <Ionicons name="gift-outline" size={19} color={colors.text} />
      </Pressable>
      ) : null}
      {notificationsOn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('tabs.notifications')}
          hitSlop={8}
          onPress={() => router.push('/notifications')}
          style={styles.iconButtonQuiet}
        >
          <Ionicons
            name={notificationsUnread > 0 ? 'notifications' : 'notifications-outline'}
            size={19}
            color={colors.text}
          />
          {notificationsUnread > 0 ? (
            <View style={styles.actionBadge}>
              <AppText
                color={colors.onPrimary}
                style={{ fontSize: 9, fontWeight: '700' }}
                numberOfLines={1}
              >
                {notificationsUnread > 99 ? '99+' : notificationsUnread}
              </AppText>
            </View>
          ) : null}
        </Pressable>
      ) : null}
      {viewMode === 'list' && filtersButtonOn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('discover.filters')}
          hitSlop={8}
          onPress={() => setFiltersOpen(true)}
          style={[
            styles.iconButtonQuiet,
            activeFilterCount > 0 ? { backgroundColor: colors.accentSoft } : null,
          ]}
        >
          <Ionicons
            name="options-outline"
            size={19}
            color={activeFilterCount > 0 ? colors.accent : colors.text}
          />
          {activeFilterCount > 0 ? (
            <View style={styles.actionBadge}>
              <AppText variant="small" color={colors.onPrimary}>
                {activeFilterCount}
              </AppText>
            </View>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );

  const renderTabs = () => (
    <View style={styles.tabSwitch}>
      {(
        [
          { mode: 'feed' as const, label: t('feed.tabLabel'), icon: 'grid-outline' as const, on: feedTabOn },
          { mode: 'list' as const, label: t('maps.listView'), icon: 'people-outline' as const, on: listTabOn },
        ]
      )
        .filter((entry) => entry.on)
        .map(({ mode, label, icon }) => {
        const active = viewMode === mode;
        return (
          <Pressable
            key={mode}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            hitSlop={4}
            onPress={() => setViewMode(mode)}
            style={({ pressed }) => [
              styles.tabSegment,
              active ? styles.tabSegmentActive : null,
              pressed ? { opacity: 0.85 } : null,
            ]}
          >
            <Ionicons
              name={icon}
              size={14}
              color={active ? colors.onPrimary : colors.textSecondary}
            />
            <AppText
              variant="caption"
              color={active ? colors.onPrimary : colors.textSecondary}
              style={{ fontWeight: active ? '700' : '500' }}
            >
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );

  const renderSearch = () =>
    searchOn ? (
    <View style={styles.searchBox}>
      <Ionicons name="search-outline" size={17} color={colors.muted} />
      <TextInput
        ref={searchInputRef}
        placeholder={t('discover.searchPlaceholder')}
        placeholderTextColor={colors.muted}
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={{ flex: 1, fontSize: 15, color: colors.text, paddingVertical: 0 }}
      />
      {search.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('discover.clear')}
          hitSlop={8}
          onPress={() => setSearch('')}
        >
          <Ionicons name="close-circle" size={17} color={colors.muted} />
        </Pressable>
      ) : null}
      {revalidating ? <ActivityIndicator size="small" color={colors.accent} /> : null}
    </View>
    ) : null;

  // Ülke çipleri ile etkin filtreler tek sırada: ayrı bir satır yer kaplamasın.
  const renderChips = () => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: spacing.sm, alignItems: 'center', paddingRight: spacing.xl }}
    >
      {countryChipsOn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: filters.countryCodes.length === 0 }}
          onPress={handleClearCountry}
          style={[styles.countryChip, filters.countryCodes.length === 0 ? styles.countryChipActive : null]}
        >
          <Ionicons
            name="globe-outline"
            size={14}
            color={filters.countryCodes.length === 0 ? colors.text : colors.textSecondary}
          />
          <AppText
            variant="small"
            color={filters.countryCodes.length === 0 ? colors.text : colors.textSecondary}
            style={{ fontWeight: filters.countryCodes.length === 0 ? '600' : '500' }}
          >
            {t('discover.all')}
          </AppText>
        </Pressable>
      ) : null}
      {(countryChipsOn ? countryRail : []).map(({ country }) => {
        const selected = filters.countryCodes.includes(country.code);
        return (
          <Pressable
            key={country.code}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => handleToggleCountry(country.code)}
            style={[styles.countryChip, selected ? styles.countryChipActive : null]}
          >
            <AppText variant="small">{flagEmoji(country.code)}</AppText>
            <AppText
              variant="small"
              color={selected ? colors.text : colors.textSecondary}
              style={{ fontWeight: selected ? '600' : '500' }}
            >
              {countryName(country, language)}
            </AppText>
          </Pressable>
        );
      })}
      {onlineFilterOn ? (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: filters.onlineOnly }}
        onPress={() => setFilters((prev) => ({ ...prev, onlineOnly: !prev.onlineOnly }))}
        style={[styles.filterChip, filters.onlineOnly ? styles.filterChipActive : null]}
      >
        <View
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: filters.onlineOnly ? colors.success : colors.muted,
          }}
        />
        <AppText variant="small" color={filters.onlineOnly ? colors.accent : colors.textSecondary}>
          {t('discover.online')}
        </AppText>
      </Pressable>
      ) : null}
      {priceFilterOn && (filters.minPrice !== MIN_PRICE_PER_MINUTE || filters.maxPrice !== MAX_PRICE_PER_MINUTE) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('discover.clear')}
          onPress={() =>
            setFilters((prev) => ({
              ...prev,
              minPrice: MIN_PRICE_PER_MINUTE,
              maxPrice: MAX_PRICE_PER_MINUTE,
            }))
          }
          style={styles.filterChip}
        >
          <Ionicons name="logo-bitcoin" size={12} color={colors.coin} />
          <AppText variant="small">
            {t('discover.priceRange', { min: filters.minPrice, max: filters.maxPrice })}
          </AppText>
          <Ionicons name="close" size={11} color={colors.muted} />
        </Pressable>
      ) : null}
      {vipFiltersOn && isVip && filters.languageCodes.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('discover.clear')}
          onPress={() => setFilters((prev) => ({ ...prev, languageCodes: [] }))}
          style={styles.filterChip}
        >
          <Ionicons name="language-outline" size={12} color={VIP_COLORS.gold} />
          <AppText variant="small">
            {t('vip.filters.language')} · {filters.languageCodes.length}
          </AppText>
          <Ionicons name="close" size={11} color={colors.muted} />
        </Pressable>
      ) : null}
      {vipFiltersOn && isVip && (filters.minAge !== null || filters.maxAge !== null) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('discover.clear')}
          onPress={() => setFilters((prev) => ({ ...prev, minAge: null, maxAge: null }))}
          style={styles.filterChip}
        >
          <Ionicons name="calendar-outline" size={12} color={VIP_COLORS.gold} />
          <AppText variant="small">
            {filters.minAge ?? 18}–{filters.maxAge ?? 80}
          </AppText>
          <Ionicons name="close" size={11} color={colors.muted} />
        </Pressable>
      ) : null}
      {vipFiltersOn && isVip && filters.videoReady ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('discover.clear')}
          onPress={() => setFilters((prev) => ({ ...prev, videoReady: false }))}
          style={styles.filterChip}
        >
          <Ionicons name="videocam-outline" size={12} color={VIP_COLORS.gold} />
          <AppText variant="small">{t('vip.filters.videoReady')}</AppText>
          <Ionicons name="close" size={11} color={colors.muted} />
        </Pressable>
      ) : null}
      {vipFiltersOn && !isVip && filtersButtonOn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('vip.filters.badge')}
          onPress={() => setFiltersOpen(true)}
          style={[styles.filterChip, { borderColor: VIP_COLORS.goldDeep }]}
        >
          <VipBadge size="xs" iconOnly />
          <AppText variant="small" color={VIP_COLORS.gold}>
            {t('vip.filters.badge')}
          </AppText>
        </Pressable>
      ) : null}
      {viewMode === 'list' && feedAdminAccess.available && hiddenDiscoverUsers.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Gizlenen profiller"
          hitSlop={6}
          onPress={() => setHiddenDiscoverOpen(true)}
          style={[styles.filterChip, styles.adminHiddenChip]}
        >
          <Ionicons name="eye-off-outline" size={13} color={colors.accent} />
          <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
            {`Gizlenen profiller · ${hiddenDiscoverUsers.length}`}
          </AppText>
        </Pressable>
      ) : null}
      {activeFilterCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={handleClearFilters}
          style={{ paddingHorizontal: 4, justifyContent: 'center' }}
        >
          <AppText variant="small" color={colors.accent}>
            {t('discover.clear')}
          </AppText>
        </Pressable>
      ) : null}
    </ScrollView>
  );

  const renderListEmpty = () => {
    if (loading) return <DiscoverSkeleton />;
    if (error) {
      return (
        <View style={{ gap: spacing.md, paddingVertical: spacing.md }}>
          <Notice tone="error" message={t(error)} />
          <Button label={t('common.retry')} variant="secondary" onPress={handleRefresh} />
        </View>
      );
    }
    return (
      <View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.sm,
          paddingVertical: spacing.xxl,
          flex: 1,
        }}
      >
        <View style={styles.emptyIcon}>
          <Ionicons name="people-outline" size={28} color={colors.muted} />
        </View>
        <AppText variant="heading" style={{ textAlign: 'center' }}>
          {t('discover.emptyTitle')}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 280 }}>
          {t('discover.emptyBody')}
        </AppText>
        {activeFilterCount > 0 || search.length > 0 ? (
          <Button
            label={t('discover.clear')}
            variant="secondary"
            onPress={() => {
              handleClearFilters();
              setSearch('');
            }}
            style={{ marginTop: spacing.sm }}
          />
        ) : null}
      </View>
    );
  };

  return (
    <Screen padded={false} edges={Platform.OS === 'android' ? [] : ['top']}>
      {viewMode === 'feed' ? (
        <>
          <View
            style={[
              styles.feedHeader,
              Platform.OS === 'android' ? { paddingTop: spacing.xl + spacing.xs } : null,
            ]}
          >
            <View style={styles.headerActionRow}>
              {renderBrand()}
              <View style={styles.actionGroup}>
                {renderStarAction()}
                {renderCoinChip()}
              </View>
            </View>
            <View style={styles.headerActionRow}>
              {renderTabs()}
              {renderQuickActions()}
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <DiscoverFeedPane onSearch={handleOpenSearch} />
          </View>
        </>
      ) : (
        <View style={{ flex: 1 }}>
          {/* Kontrol çubuğu ekranın üstünde sabit durur; akışta yalnızca
              yüksekliği kadar boşluk bırakır. */}
          <View
            style={styles.stickyBar}
            onLayout={
              collapseFiltersOnScroll
                ? undefined
                : (event) => {
                    const measured = Math.ceil(event.nativeEvent.layout.height);
                    setBarHeight((prev) => (Math.abs(prev - measured) > 1 ? measured : prev));
                  }
            }
          >
            <View
              style={[
                styles.stickyBarInner,
                collapseFiltersOnScroll ? { paddingTop: spacing.xl + spacing.xs } : null,
              ]}
              onLayout={
                collapseFiltersOnScroll
                  ? (event) => {
                      const measured = Math.ceil(event.nativeEvent.layout.height);
                      setTopBarHeight((prev) =>
                        Math.abs(prev - measured) > 1 ? measured : prev
                      );
                    }
                  : undefined
              }
            >
              <View style={styles.headerActionRow}>
                {renderBrand()}
                <View style={styles.actionGroup}>
                  {renderStarAction()}
                  {renderCoinChip()}
                </View>
              </View>
              <View style={styles.headerActionRow}>
                {renderTabs()}
                {renderQuickActions()}
              </View>
              {collapseFiltersOnScroll ? null : (
                <>
                  <View style={styles.headerActionRow}>
                    <View style={{ flex: 1 }}>{renderChips()}</View>
                  </View>
                  {searchOn ? (
                    <View style={styles.headerActionRow}>
                      <View style={{ flex: 1 }}>{renderSearch()}</View>
                    </View>
                  ) : null}
                </>
              )}
            </View>
            <Animated.View style={[styles.stickyBarEdge, { opacity: barEdgeOpacity }]} />
          </View>

          <View style={{ flex: 1 }}>
            <FlatList
              ref={listRef}
              data={rows}
              keyExtractor={(item) => item.map((entry) => entry.id).join('_')}
              renderItem={({ item }) => (
                <DiscoverRow
                  item={item}
                  adminEnabled={feedAdminAccess.available}
                  onOpen={handleOpenProfile}
                  onCall={handleCall}
                  onReport={handleReport}
                  onAdmin={handleAdminDiscoverOpen}
                />
              )}
              onScroll={handleListScroll}
              scrollEventThrottle={16}
              ListHeaderComponent={
                collapseFiltersOnScroll ? (
                  // Yapışkan üst satırların yeri + kaydıkça katlanan arama ve
                  // ülke filtre satırları.
                  <View>
                    <View style={{ height: topBarHeight }} />
                    <View style={{ gap: spacing.sm, paddingTop: spacing.md }}>
                      <View style={styles.headerActionRow}>
                        <View style={{ flex: 1 }}>{renderChips()}</View>
                      </View>
                      {searchOn ? (
                        <View style={styles.headerActionRow}>
                          <View style={{ flex: 1 }}>{renderSearch()}</View>
                        </View>
                      ) : null}
                    </View>
                  </View>
                ) : (
                  // Yapışkan çubuğun akıştaki yeri
                  <View style={{ height: barHeight }} />
                )
              }
              contentContainerStyle={{
                paddingHorizontal: spacing.xl,
                paddingTop: 0,
                paddingBottom: spacing.xxl,
                gap: spacing.md,
                flexGrow: 1,
              }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.8}
              initialNumToRender={6}
              maxToRenderPerBatch={6}
              windowSize={7}
              removeClippedSubviews={Platform.OS === 'android'}
              updateCellsBatchingPeriod={40}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                  tintColor={colors.accent}
                  colors={[colors.accent]}
                />
              }
              ListEmptyComponent={renderListEmpty()}
              ListFooterComponent={
                loadingMore ? (
                  <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                    <ActivityIndicator color={colors.accent} />
                  </View>
                ) : moreError ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={handleLoadMore}
                    style={{ paddingVertical: spacing.lg, alignItems: 'center' }}
                  >
                    <AppText variant="caption" color={colors.accent}>
                      {t('common.retry')}
                    </AppText>
                  </Pressable>
                ) : !hasMore && users.length > 0 ? (
                  <AppText
                    variant="small"
                    color={colors.muted}
                    style={{ textAlign: 'center', paddingVertical: spacing.lg }}
                  >
                    {t('discover.endList')}
                  </AppText>
                ) : undefined
              }
            />
            {adminDiscoverNotice ? (
              <View pointerEvents="none" style={styles.adminNoticeWrap}>
                <View style={styles.adminNotice}>
                  <Ionicons name="checkmark-circle" size={15} color={colors.onPrimary} />
                  <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '700' }}>
                    {adminDiscoverNotice}
                  </AppText>
                </View>
              </View>
            ) : null}
          </View>
        </View>
      )}

      <DiscoverFiltersModal
        visible={filtersOpen}
        initialFilters={modalFilters}
        onApply={handleApplyFilters}
        onClose={() => setFiltersOpen(false)}
        isVip={isVip}
      />

      <CoinPurchaseSheet
        visible={coinSheetOpen}
        onClose={closeCoinSheet}
        wallet={coinWallet}
        onWalletChange={setCoinWallet}
      />

      <DiscoverAdminSheet
        visible={Boolean(adminDiscoverTarget)}
        target={adminDiscoverTarget}
        access={feedAdminAccess}
        currentUserId={discoverUserId}
        hiddenCount={hiddenDiscoverUsers.length}
        onClose={() => setAdminDiscoverTarget(null)}
        onLocalHide={handleAdminDiscoverLocalHide}
        onGlobalHidden={handleAdminDiscoverGlobalHidden}
        onOpenHidden={() => setHiddenDiscoverOpen(true)}
      />
      <HiddenDiscoverUsersSheet
        visible={hiddenDiscoverOpen}
        entries={hiddenDiscoverUsers}
        onClose={() => setHiddenDiscoverOpen(false)}
        onRestore={restoreDiscoverUserLocal}
        onRestoreAll={restoreAllDiscoverUsersLocal}
      />
    </Screen>
  );
}

const styles = themedStyles(() => ({
  feedHeader: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  headerActionRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: spacing.md,
    minHeight: 40,
  },
  brandRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
  },
  brandLogo: {
    width: 36,
    height: 29,
  },
  actionGroup: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  iconButtonQuiet: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  actionBadge: {
    position: 'absolute' as const,
    top: -4,
    end: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.accent,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  countryNewBadge: {
    position: 'absolute' as const,
    top: -7,
    end: -7,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: '#16A34A',
    borderWidth: 1.5,
    borderColor: colors.background,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    zIndex: 2,
    elevation: 4,
  },
  countryNewBadgeText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '800' as const,
    letterSpacing: -0.1,
  },
  searchBox: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  filterChip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  filterChipActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginBottom: spacing.xs,
  },
  stickyBar: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    zIndex: 5,
    elevation: 3,
    backgroundColor: colors.background,
  },
  stickyBarInner: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  stickyBarEdge: {
    height: 1,
    backgroundColor: colors.border,
  },
  tabSwitch: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 2,
    padding: 3,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabSegment: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  tabSegmentActive: {
    backgroundColor: colors.accent,
  },
  countryChip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  countryChipActive: {
    backgroundColor: colors.surfaceStrong,
    borderColor: colors.borderStrong,
  },
  adminHiddenChip: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  adminNoticeWrap: {
    position: 'absolute' as const,
    start: 0,
    end: 0,
    bottom: 84,
    alignItems: 'center' as const,
  },
  adminNotice: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
}));


