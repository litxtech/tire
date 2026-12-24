import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentRef,
} from 'react';
import {
  ActivityIndicator,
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
import { useTabBarBottomInset } from '@/constants/tabBar';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useCall } from '@/features/calls/CallContext';
import { CampaignBannerBoard } from '@/features/campaigns';
import { AnnouncementBanner } from '@/features/announcements';
import { fetchCoinWallet } from '@/features/coins/api';
import { CoinBalanceChip } from '@/features/coins/components/CoinBalanceChip';
import { CoinPurchaseSheet } from '@/features/coins/components/CoinPurchaseSheet';
import { alertCallFailure } from '@/features/coins/components/useCoinPurchaseSheet';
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
import {
  getDiscoverViewMode,
  setDiscoverViewMode,
  subscribeDiscoverViewMode,
} from '@/features/discover/viewMode';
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
import { StartChatBanner } from '@/features/onboarding/components/StartChatBanner';
import { GenderPromptBanner } from '@/features/profile/components/GenderPromptBanner';
import { useUserPreview } from '@/features/profile/UserPreviewProvider';
import { StarEntryButton } from '@/features/star/StarEntryButton';
import { useTheme } from '@/features/theme/ThemeProvider';
import { prewarmWorldClockItems } from '@/features/worldClock/items';
import { useCountryNewPosts } from '@/features/worldClock/useCountryNewPosts';
import { loadVipStatus, useVipStatusState } from '@/features/vip/statusStore';
import { VIP_COLORS } from '@/features/vip/vipTheme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { runWithRetry } from '@/services/retry';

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
  let changed = false;
  const next = prev.map((user) => {
    const fresh = byId.get(user.id);
    // Değişen bir alan yoksa aynı nesne referansı korunur; böylece kartın
    // memo'su bozulmaz ve tazeleme turunda tüm liste yeniden çizilmez.
    if (
      !fresh ||
      (user.inCall === fresh.inCall &&
        user.identityVerified === fresh.identityVerified &&
        user.identityGender === fresh.identityGender)
    ) {
      return user;
    }
    changed = true;
    return {
      ...user,
      inCall: fresh.inCall,
      identityVerified: fresh.identityVerified,
      identityGender: fresh.identityGender,
    };
  });
  return changed ? next : prev;
}

interface DiscoverRowsCacheEntry {
  hiddenIds: ReadonlySet<string>;
  rows: DiscoverUser[][];
}

// Kullanıcı dizisi başına gruplama önbelleği. Satır dizileri, içindeki
// kullanıcı nesneleri değişmediği sürece önceki referansıyla tekrar kullanılır;
// böylece tek bir kartın tazelenmesi tüm satırları yeniden çizdirmez. Kaydırma
// sırasında görülen takılma ve ısınma büyük ölçüde bu gereksiz yeniden
// çizimlerden kaynaklanıyordu.
const discoverRowsCache = new WeakMap<DiscoverUser[], DiscoverRowsCacheEntry>();
let lastDiscoverRows: DiscoverUser[][] = [];

function buildDiscoverRows(
  users: DiscoverUser[],
  hiddenIds: ReadonlySet<string>
): DiscoverUser[][] {
  const cached = discoverRowsCache.get(users);
  if (cached && cached.hiddenIds === hiddenIds) return cached.rows;

  const visibleUsers = users.filter((entry) => !hiddenIds.has(entry.id));
  const previous = lastDiscoverRows;
  if (
    previous.length === Math.ceil(visibleUsers.length / 2) &&
    visibleUsers.every((entry, index) => previous[index >> 1][index & 1] === entry)
  ) {
    return previous;
  }

  const grouped: DiscoverUser[][] = [];
  for (let index = 0; index < visibleUsers.length; index += 2) {
    const pair = visibleUsers.slice(index, index + 2);
    const old = previous[index >> 1];
    grouped.push(
      old && old.length === pair.length && old.every((entry, position) => entry === pair[position])
        ? old
        : pair
    );
  }

  discoverRowsCache.set(users, { hiddenIds, rows: grouped });
  lastDiscoverRows = grouped;
  return grouped;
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

function discoverRowKey(item: DiscoverUser[]): string {
  return item.map((entry) => entry.id).join('_');
}

const DiscoverRow = memo(function DiscoverRow({ item, adminEnabled, onOpen, onCall, onReport, onAdmin }: DiscoverRowProps) {
  const { t } = useI18n();
  return (
    // paddingTop satırlar arası dikey boşluğu hücre ölçümüne dahil eder; böylece
    // tüm satırlar eşit uzunlukta olur ve kaydırma ofsetleri şaşmaz.
    <View style={{ flexDirection: 'row', gap: 10, paddingTop: 10 }}>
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
});

function DiscoverSkeleton() {
  return (
    <View style={{ gap: spacing.md, paddingVertical: spacing.xs }}>
      {[0, 1, 2].map((row) => (
        <View key={row} style={{ flexDirection: 'row', gap: 10 }}>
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
  const { t, language, locale } = useI18n();
  const { mode } = useTheme();
  const tabBarBottom = useTabBarBottomInset(spacing.lg);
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
  const wealthOn = useFeature('discover.wealth');
  const giftsOn = useFeature('discover.gifts');
  const notificationsOn = useFeature('tab.notifications');
  const { unread: notificationsUnread } = useNotifications();
  const {
    count: countryNewCount,
    refresh: refreshCountryNewPosts,
    markSeen: markCountryNewSeen,
  } = useCountryNewPosts(user?.id ?? null);
  const searchOn = useFeature('discover.search');
  const countryChipsOn = useFeature('discover.country_chips');
  const onlineFilterOn = useFeature('discover.online_filter');
  const priceFilterOn = useFeature('discover.price_filter');
  const vipFiltersOn = useFeature('discover.vip_filters');
  const worldClockOn = useFeature('discover.world_clock');
  const campaignBannerOn = useFeature('discover.campaign_banner');
  // Duyuru şeridi: ülke çiplerinin hemen üstünde, yönetici kapatabilir.
  const announcementBannerOn = useFeature('discover.announcement_banner');
  const adminHiddenOn = useFeature('discover.admin_hidden');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const searchInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [filters, setFilters] = useState<DiscoverFilters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [coinWallet, setCoinWallet] = useState<CoinWallet | null>(null);
  const [coinSheetOpen, setCoinSheetOpen] = useState(false);
  const closeCoinSheet = useCallback(() => setCoinSheetOpen(false), []);
  const openCoinSheet = useCallback(() => setCoinSheetOpen(true), []);

  // Uygulama açılışı doğrudan kullanıcı listesiyle karşılanır; akış ikinci görünümde.
  // Görünüm alt menüdeki "Keşfet"/"Akış" düğmeleriyle de değiştiği için depoda tutulur.
  const viewMode = useSyncExternalStore(
    subscribeDiscoverViewMode,
    getDiscoverViewMode,
    getDiscoverViewMode
  );

  useEffect(() => {
    if (viewMode === 'feed' && !feedTabOn && listTabOn) setDiscoverViewMode('list');
    else if (viewMode === 'list' && !listTabOn && feedTabOn) setDiscoverViewMode('feed');
  }, [viewMode, feedTabOn, listTabOn]);

  // Kullanıcı araması keşfet alanına taşındı; listede yalnızca filtre kalır.

  const [users, setUsers] = useState<DiscoverUser[]>([]);
  useEffect(
    () =>
      subscribeDiscoverCover((patch) => {
        setUsers((prev) => {
          let changed = false;
          const next = prev.map((entry) => {
            if (entry.id !== patch.userId || entry.coverUrl === patch.coverUrl) return entry;
            changed = true;
            return { ...entry, coverUrl: patch.coverUrl };
          });
          return changed ? next : prev;
        });
      }),
    []
  );
  const [loading, setLoading] = useState(true);
  const [revalidating, setRevalidating] = useState(false);
  // Arka plan tazeleme göstergesinin sahibi olan istek; istek yarışta kaybederse
  // (sessiz tazeleme requestRef'i ileri atabilir) göstergeyi yine de kaldırmalı.
  const revalidatingOwnerRef = useRef(0);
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
  // Çubuğun alt kenarı kaydırma ilerledikçe belirir. JS sürücülü her kare
  // setValue yerine eşik geçişinde native sürücülü opaklık animasyonu çalışır.
  const [barEdgeOpacity] = useState(() => new Animated.Value(0));
  const barEdgeShownRef = useRef(false);
  const resetBarEdge = useCallback(() => {
    barEdgeShownRef.current = false;
    barEdgeOpacity.stopAnimation();
    barEdgeOpacity.setValue(0);
  }, [barEdgeOpacity]);
  const handleListScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const shown = event.nativeEvent.contentOffset.y > 12;
      if (shown === barEdgeShownRef.current) return;
      barEdgeShownRef.current = shown;
      Animated.timing(barEdgeOpacity, {
        toValue: shown ? 1 : 0,
        duration: 160,
        useNativeDriver: true,
      }).start();
    },
    [barEdgeOpacity]
  );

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
    // AsyncStorage askıda kalırsa bile 3 saniye sonra filtreler hazır kabul edilir.
    const safetyTimer = setTimeout(() => {
      if (active) setFiltersReady(true);
    }, 3_000);
    AsyncStorage.getItem(DISCOVER_FILTERS_KEY)
      .then((raw) => {
        if (!active) return;
        if (raw) {
          try {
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
          } catch {
            // Bozuk kayıt varsayılanlarla devam eder.
          }
        }
      })
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(safetyTimer);
        if (active) setFiltersReady(true);
      });
    return () => {
      active = false;
      clearTimeout(safetyTimer);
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
    resetBarEdge();
  }, [queryKey, resetBarEdge]);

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
      revalidatingOwnerRef.current = requestId;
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

    runWithRetry(() => fetchDiscoverPageBase(query, DISCOVER_PAGE_SIZE, null, 0), {
      attempts: 2,
      timeoutMs: 8_000,
      delayMs: 500,
      fallback: 'errors.loadFailed',
    })
      .then((page) => {
        if (!active || requestId !== requestRef.current) return;
        // Oturum başlığı düştüğünde discover RPC'si hata fırlatmadan sıfır satır
        // döndürür. Önbellekten çizilmiş bir liste varken boş sayfayı onun yerine
        // çizmek ve önbelleğe yazmak, ekrandaki kişilerin kaybolup boş kalmasına
        // yol açardı; bu yüzden boş yanıt var olan listeyi ezmez.
        if (page.users.length === 0 && cached && cached.users.length > 0) {
          lastLoadedAtRef.current = Date.now();
          return;
        }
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
        } else if (revalidatingOwnerRef.current === requestId) {
          // İstek yarışta kaybetse de gösterge kalkmalı; yoksa arama kutusunda
          // dönen gösterge ve sayfalama kilitlenir.
          setRevalidating(false);
        }
      });

    return () => {
      active = false;
    };
  }, [authLoading, user, filtersReady, filters, debouncedSearch, queryKey]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Güvenlik ağı: filtreler hiç hazır olmazsa veya yükleme beklenmedik biçimde
  // askıda kalırsa 15 saniye sonra iskelet kaldırılır ve hata gösterilir.
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      if (requestRef.current === 0) {
        // İlk yükleme hiç başlamadıysa filtreleri hazır kabul et.
        setFiltersReady(true);
      }
      requestRef.current += 1;
      setLoading(false);
      setRevalidating(false);
      setError((prev) => prev ?? 'errors.network');
    }, 15_000);
    return () => clearTimeout(timer);
  }, [loading]);

  const handleRefresh = useCallback(async () => {
    if (!user) return;
    const requestId = ++requestRef.current;
    const query = { ...filters, search: debouncedSearch };
    setRefreshing(true);
    setMoreError(null);
    try {
      const page = await runWithRetry(() => fetchDiscoverPageBase(query, DISCOVER_PAGE_SIZE, null, 0), {
        attempts: 2,
        timeoutMs: 8_000,
        delayMs: 500,
        fallback: 'errors.loadFailed',
      });
      if (requestId !== requestRef.current) return;
      // Parmakla yenilemede boş yanıt var olan listeyi silmez: ekran zaten
      // boşsa (filtreler hiç eşleşmiyorsa) boş çizilir, doluysa korunur.
      if (page.users.length === 0 && usersRef.current.length > 0) return;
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
      const page = await runWithRetry(() => fetchDiscoverPageBase(query, DISCOVER_PAGE_SIZE, null, 0), {
        attempts: 1,
        timeoutMs: 8_000,
        fallback: 'errors.loadFailed',
      });
      if (requestId !== requestRef.current) return;
      // Kullanıcı sayfaları ilerletmişse ilk sayfayı değiştirip listeyi kısaltma.
      // Görünürlük değiştiyse eski listeyi tamamen yenisiyle değiştir.
      if (!force && usersRef.current.length > DISCOVER_PAGE_SIZE) return;
      if (force) {
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
        resetBarEdge();
      }
      // Görünürlük değişiminde de boş yanıt var olan listeyi silmez; istek
      // oturum başlığı düştüğünde hatasız sıfır satır döndürüyor.
      if (page.users.length === 0 && usersRef.current.length > 0) return;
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
  }, [user, filtersReady, filters, debouncedSearch, queryKey, resetBarEdge]);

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
      const page = await runWithRetry(
        () => fetchDiscoverPageBase(query, DISCOVER_PAGE_SIZE, pageCursor, offset),
        { attempts: 2, timeoutMs: 8_000, delayMs: 500, fallback: 'errors.loadFailed' }
      );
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
        isRich: target.isRich,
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
        alertCallFailure(t, error, openCoinSheet);
      });
    },
    [openCoinSheet, startCall, t]
  );

  /** Gönderi pencerelerindeki arama düğmesi; aynı coin sayfasını kullanır. */
  const handleCallUser = useCallback(
    (userId: string) => {
      startCall(userId).catch((error) => {
        alertCallFailure(t, error, openCoinSheet);
      });
    },
    [openCoinSheet, startCall, t]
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

  // Liste hücreleri kararlı geri çağrı alır; kaydırma sırasında başlık/durum
  // güncellemeleri tüm satırları yeniden çizmez.
  const renderDiscoverRow = useCallback(
    ({ item }: { item: DiscoverUser[] }) => (
      <DiscoverRow
        item={item}
        adminEnabled={feedAdminAccess.available}
        onOpen={handleOpenProfile}
        onCall={handleCall}
        onReport={handleReport}
        onAdmin={handleAdminDiscoverOpen}
      />
    ),
    [
      feedAdminAccess.available,
      handleOpenProfile,
      handleCall,
      handleReport,
      handleAdminDiscoverOpen,
    ]
  );
  const discoverListContentStyle = useMemo(
    () => ({
      // Kartlar ekran kenarına biraz daha yaklaşır; liste pencereleri genişler.
      // Dikey boşluk contentContainer gap yerine satır hücresinin içinde tutulur;
      // gap, hücre ölçümlerine girmediği için VirtualizedList ofset tahminlerini
      // satır başına 10px kaydırır ve kaydırmada titreme yapar.
      paddingHorizontal: spacing.md,
      paddingTop: 0,
      paddingBottom: tabBarBottom,
      flexGrow: 1,
    }),
    [tabBarBottom]
  );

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

  const rows = useMemo(
    () => buildDiscoverRows(users, hiddenDiscoverUserIds),
    [users, hiddenDiscoverUserIds]
  );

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
  const [barHeight, setBarHeight] = useState(188);
  // Android'de arama kutusu ve ülke çipleri kaydırmayla birlikte kademeli
  // katlanır: yapışkan çubukta yalnızca marka/sekmeler satırları kalır, geri
  // kalan filtre satırları listenin başlığı olarak akışta yukarı kayar.
  const collapseFiltersOnScroll = Platform.OS === 'android';
  const [topBarHeight, setTopBarHeight] = useState(124);

  // Feed'dan geri dönüldüğünde liste baştan görünür; kenar çizgisi açık kalmasın.
  useEffect(() => {
    if (viewMode === 'list') resetBarEdge();
  }, [viewMode, resetBarEdge]);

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
        onPress={openCoinSheet}
      />
    ) : null;

  // SIGO STAR kartları akıştan kaldırıldı; giriş noktası başlıktaki altın düğme.
  const renderStarAction = () =>
    starOn ? <StarEntryButton onPress={() => router.push('/star')} /> : null;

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

  // Başlık kısayolları tek boyutta (36×36) durur; coin çipiyle aynı çizgide kalır.
  const renderQuickActions = () => (
    <View style={styles.actionGroup}>
      {wealthOn ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('wealth.title')}
        hitSlop={8}
        onPress={() => router.push('/wealth')}
        style={styles.iconButtonQuiet}
      >
        <Ionicons name="trophy-outline" size={18} color={colors.text} />
      </Pressable>
      ) : null}
      {worldClockOn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            countryNewCount > 0
              ? `${t('worldClock.title')} · ${t('worldClock.newBadge', { count: countryNewCount })}`
              : t('worldClock.title')
          }
          hitSlop={8}
          onPressIn={() => prewarmWorldClockItems(language, locale)}
          onPress={() => {
            markCountryNewSeen();
            router.push('/world-clock');
          }}
          style={[styles.iconButtonQuiet, { backgroundColor: colors.accentSoft }]}
        >
          <Ionicons name="earth-outline" size={18} color={colors.accent} />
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
      ) : null}
      {giftsOn ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('wealth.tab.gifts')}
        hitSlop={8}
        onPress={() => router.push({ pathname: '/wealth', params: { tab: 'gifts' } })}
        style={styles.iconButtonQuiet}
      >
        <Ionicons name="gift-outline" size={18} color={colors.text} />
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
            size={18}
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
    </View>
  );

  // "Akış"/"Liste" görünüm anahtarı alt menüye taşındı; başlıkta artık durmaz.

  // Kullanıcı araması keşfet alanında; listenin filtre düğmesi kaldırıldı,
  // filtreler ülke çiplerinden ve VIP filtre çipinden yönetilir.
  const renderSearchRow = () => {
    if (!searchOn) return null;
    return (
      <View style={styles.searchRow}>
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
      </View>
    );
  };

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
      {vipFiltersOn && !isVip ? (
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
      {adminHiddenOn && viewMode === 'list' && feedAdminAccess.available && hiddenDiscoverUsers.length > 0 ? (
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

  const renderListFooter = () =>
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
    ) : undefined;

  // Keşfet alanında arama yapılıyorken içerik ızgarası yerine eşleşen
  // profiller görünür; ızgara durumu kaybolmasın diye gizli tutulur.
  const exploreSearching = search.trim().length > 0;

  return (
    <Screen padded={false} edges={Platform.OS === 'android' ? [] : ['top']}>
      {viewMode === 'feed' ? (
        // Referanstaki keşfet alanı: başlık yok, arama satırı ve içerik ızgarası
        // doğrudan üstten başlar. Kullanıcı araması listeden buraya taşındı;
        // arama yapınca eşleşen profiller ızgaranın yerinde görünür.
        <View
          style={[
            { flex: 1 },
            Platform.OS === 'android' ? { paddingTop: spacing.xl + spacing.xs } : null,
          ]}
        >
          <View style={styles.exploreSearchWrap}>{renderSearchRow()}</View>
          <View style={{ flex: 1, display: exploreSearching ? 'none' : 'flex' }}>
            <DiscoverFeedPane onCallUser={handleCallUser} />
          </View>
          {exploreSearching ? (
            <FlatList
              data={rows}
              keyExtractor={discoverRowKey}
              renderItem={renderDiscoverRow}
              contentContainerStyle={discoverListContentStyle}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.8}
              initialNumToRender={5}
              maxToRenderPerBatch={4}
              windowSize={5}
              removeClippedSubviews={false}
              updateCellsBatchingPeriod={60}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                  tintColor={colors.accent}
                  colors={[colors.accent]}
                />
              }
              ListEmptyComponent={renderListEmpty()}
              ListFooterComponent={renderListFooter()}
            />
          ) : null}
        </View>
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
                {/* Kampanya panosu: yayında banner yoksa boşluk düğmeleri sağda tutar. */}
                {campaignBannerOn ? (
                  <CampaignBannerBoard />
                ) : (
                  <View style={{ flex: 1 }} />
                )}
                {renderQuickActions()}
              </View>
              {announcementBannerOn && !collapseFiltersOnScroll ? (
                <View style={styles.announcementRow}>
                  <AnnouncementBanner locale={language} />
                </View>
              ) : null}
              {collapseFiltersOnScroll ? null : (
                <View style={styles.filterRow}>
                  <View style={{ flex: 1 }}>{renderChips()}</View>
                </View>
              )}
            </View>
            <Animated.View style={[styles.stickyBarEdge, { opacity: barEdgeOpacity }]} />
          </View>

          <View style={{ flex: 1 }}>
            <FlatList
              ref={listRef}
              data={rows}
              keyExtractor={discoverRowKey}
              renderItem={renderDiscoverRow}
              onScroll={handleListScroll}
              scrollEventThrottle={100}
              ListHeaderComponent={
                collapseFiltersOnScroll ? (
                  // Yapışkan üst satırların yeri + kaydıkça katlanan arama ve
                  // ülke filtre satırları.
                  <View>
                    <View style={{ height: topBarHeight }} />
                    <View style={{ gap: spacing.sm, paddingTop: spacing.md }}>
                      {announcementBannerOn ? (
                        <View style={styles.announcementRow}>
                          <AnnouncementBanner locale={language} />
                        </View>
                      ) : null}
                      <View style={styles.filterRow}>
                        <View style={{ flex: 1 }}>{renderChips()}</View>
                      </View>
                    </View>
                    <GenderPromptBanner style={{ marginTop: spacing.md }} />
                    <StartChatBanner style={{ marginTop: spacing.sm }} />
                  </View>
                ) : (
                  // Yapışkan çubuğun akıştaki yeri
                  <View>
                    <View style={{ height: barHeight }} />
                    <GenderPromptBanner style={{ marginTop: spacing.xs }} />
                    <StartChatBanner style={{ marginTop: spacing.xs }} />
                  </View>
                )
              }
              contentContainerStyle={discoverListContentStyle}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.8}
              initialNumToRender={5}
              maxToRenderPerBatch={4}
              windowSize={5}
              // Android'de subview kırpma, hücreler ekran dışına çıkıp geri
              // geldiğinde yeniden bağlanma titremesine yol açar.
              removeClippedSubviews={false}
              updateCellsBatchingPeriod={60}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                  tintColor={colors.accent}
                  colors={[colors.accent]}
                />
              }
              ListEmptyComponent={renderListEmpty()}
              ListFooterComponent={renderListFooter()}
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
    gap: 6,
  },
  filterRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
  },
  // Duyuru şeridi: ülke çiplerinin hemen üstünde, tam genişlik, 52 px.
  announcementRow: {
    marginBottom: spacing.sm,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  iconButtonQuiet: {
    width: 36,
    height: 36,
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
  // Keşfet alanındaki arama satırı: içerik ızgarasının üstünde sabit durur.
  exploreSearchWrap: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  searchRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
  },
  searchBox: {
    flex: 1,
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
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  stickyBarEdge: {
    height: 1,
    backgroundColor: colors.border,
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


