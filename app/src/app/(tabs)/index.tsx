import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { fetchCountryUserCounts, fetchDiscoverUsers } from '@/features/discover/api';
import { DiscoverCard } from '@/features/discover/components/DiscoverCard';
import { DiscoverFiltersModal } from '@/features/discover/components/DiscoverFiltersModal';
import {
  DISCOVER_PAGE_SIZE,
  MAX_PRICE_PER_MINUTE,
  MIN_PRICE_PER_MINUTE,
} from '@/features/discover/constants';
import type { DiscoverFilters, DiscoverUser } from '@/features/discover/types';
import { DiscoverFeedPane } from '@/features/feed/components/DiscoverFeedPane';
import { STAR_GOLD } from '@/features/star/api';
import { useTheme } from '@/features/theme/ThemeProvider';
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

// Öncelikli ülkeler: kullanıcı sayısı eşitse bu sıraya göre listelenir.
const PRIORITY_COUNTRIES = ['TR', 'ES', 'PH', 'SY', 'VE', 'CO'];

// Liste sekmesi verisi sekmeye her dönüşte değil, bayatladığında sessizce tazelenir.
const DISCOVER_REVALIDATE_MS = 30_000;
const COUNTRY_COUNTS_TTL = 5 * 60_000;

let countryCountsCache: { at: number; rows: { code: string; count: number }[] } | null = null;

interface DiscoverRowProps {
  item: DiscoverUser[];
  onOpen: (user: DiscoverUser) => void;
  onCall: (user: DiscoverUser) => void;
  onReport: (user: DiscoverUser) => void;
}

function DiscoverRow({ item, onOpen, onCall, onReport }: DiscoverRowProps) {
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
              style={{ flex: 1, height: 260, borderRadius: radius.lg, backgroundColor: colors.surface }}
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
  const { user, loading: authLoading } = useAuth();
  const { startCall } = useCall();
  const { snapshot: vipSnapshot } = useVipStatusState();
  const isVip = Boolean(vipSnapshot?.isVip);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState<DiscoverFilters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [coinWallet, setCoinWallet] = useState<CoinWallet | null>(null);
  const [coinSheetOpen, setCoinSheetOpen] = useState(false);
  const closeCoinSheet = useCallback(() => setCoinSheetOpen(false), []);

  const [viewMode, setViewMode] = useState<'feed' | 'list'>('feed');

  const [users, setUsers] = useState<DiscoverUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [moreError, setMoreError] = useState<TranslationKey | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [countryCounts, setCountryCounts] = useState<{ code: string; count: number }[]>(
    () => countryCountsCache?.rows ?? []
  );

  const requestRef = useRef(0);
  const usersRef = useRef<DiscoverUser[]>([]);
  const firstFocusRef = useRef(true);
  const loadingMoreRef = useRef(false);
  const lastLoadedAtRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const loadCountryCounts = useCallback(async () => {
    if (countryCountsCache && Date.now() - countryCountsCache.at < COUNTRY_COUNTS_TTL) return;
    try {
      const rows = await fetchCountryUserCounts();
      const mapped = rows.map((row) => ({ code: row.countryCode.toUpperCase(), count: row.userCount }));
      countryCountsCache = { at: Date.now(), rows: mapped };
      setCountryCounts(mapped);
    } catch {
      // Ülke çipleri yüklenemezse keşif akışı etkilenmez.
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

  useEffect(() => {
    if (authLoading || !user) return;

    let active = true;
    const requestId = ++requestRef.current;

    fetchDiscoverUsers({ ...filters, search: debouncedSearch }, DISCOVER_PAGE_SIZE, 0)
      .then((rows) => {
        if (!active || requestId !== requestRef.current) return;
        setUsers(rows);
        setHasMore(rows.length === DISCOVER_PAGE_SIZE);
        setError(null);
        lastLoadedAtRef.current = Date.now();
      })
      .catch((err) => {
        if (!active || requestId !== requestRef.current) return;
        setUsers([]);
        setHasMore(false);
        setError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
      })
      .finally(() => {
        if (active && requestId === requestRef.current) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authLoading, user, filters, debouncedSearch]);

  const handleRefresh = useCallback(async () => {
    if (!user) return;
    const requestId = ++requestRef.current;
    setRefreshing(true);
    setMoreError(null);
    try {
      const rows = await fetchDiscoverUsers({ ...filters, search: debouncedSearch }, DISCOVER_PAGE_SIZE, 0);
      if (requestId !== requestRef.current) return;
      setUsers(rows);
      setHasMore(rows.length === DISCOVER_PAGE_SIZE);
      setError(null);
      lastLoadedAtRef.current = Date.now();
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setRefreshing(false);
    }
  }, [user, filters, debouncedSearch]);

  // Sekmeye dönüşte simge göstermeden tazeler; hata olursa eldeki liste korunur.
  const silentRefresh = useCallback(async () => {
    if (!user) return;
    const requestId = ++requestRef.current;
    try {
      const rows = await fetchDiscoverUsers({ ...filters, search: debouncedSearch }, DISCOVER_PAGE_SIZE, 0);
      if (requestId !== requestRef.current) return;
      // Kullanıcı sayfaları ilerletmişse ilk sayfayı değiştirip listeyi kısaltma.
      if (usersRef.current.length > DISCOVER_PAGE_SIZE) return;
      setUsers(rows);
      setHasMore(rows.length === DISCOVER_PAGE_SIZE);
      setError(null);
      lastLoadedAtRef.current = Date.now();
    } catch {
      // Sessiz tazeleme başarısızsa ekrandaki liste bozulmaz.
    }
  }, [user, filters, debouncedSearch]);

  const handleLoadMore = useCallback(async () => {
    if (!user || loading || loadingMoreRef.current || refreshing || !hasMore) return;
    loadingMoreRef.current = true;
    const requestId = requestRef.current;
    setLoadingMore(true);
    setMoreError(null);
    const offset = usersRef.current.length;
    try {
      const rows = await fetchDiscoverUsers({ ...filters, search: debouncedSearch }, DISCOVER_PAGE_SIZE, offset);
      if (requestId !== requestRef.current) return;
      setUsers((prev) => {
        const existing = new Set(prev.map((entry) => entry.id));
        return [...prev, ...rows.filter((entry) => !existing.has(entry.id))];
      });
      setHasMore(rows.length === DISCOVER_PAGE_SIZE);
      lastLoadedAtRef.current = Date.now();
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setMoreError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [user, loading, refreshing, hasMore, filters, debouncedSearch]);

  const silentRefreshRef = useRef(silentRefresh);
  useEffect(() => {
    silentRefreshRef.current = silentRefresh;
  }, [silentRefresh]);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void loadCountryCounts();
      void loadVipStatus();
      void refreshCoinWallet();
      if (firstFocusRef.current) {
        firstFocusRef.current = false;
        return;
      }
      // Yeni veri varsa çekme göstergesi olmadan arka planda yenilenir.
      if (Date.now() - lastLoadedAtRef.current > DISCOVER_REVALIDATE_MS) {
        void silentRefreshRef.current();
      }
    }, [user, loadCountryCounts, refreshCoinWallet])
  );

  const handleOpenProfile = useCallback(
    (target: DiscoverUser) => {
      router.push(`/u/${target.username}`);
    },
    [router]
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

  const countryRail = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of countryCounts) counts.set(row.code, row.count);
    for (const code of PRIORITY_COUNTRIES) {
      if (!counts.has(code)) counts.set(code, 0);
    }
    const entries: { country: NonNullable<ReturnType<typeof getCountry>>; count: number }[] = [];
    counts.forEach((count, code) => {
      const country = getCountry(code);
      if (country) entries.push({ country, count });
    });
    entries.sort(
      (a, b) =>
        b.count - a.count ||
        priorityRank(a.country.code) - priorityRank(b.country.code) ||
        a.country.code.localeCompare(b.country.code)
    );
    return entries;
  }, [countryCounts]);

  const rows = useMemo(() => {
    const grouped: DiscoverUser[][] = [];
    for (let index = 0; index < users.length; index += 2) {
      grouped.push(users.slice(index, index + 2));
    }
    return grouped;
  }, [users]);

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
      countryCodes: prev.countryCodes.includes(code) ? [] : [code],
    }));
  };

  // Liste sekmesinde kontrol çubuğu akış dışında (absolute) tutulur; akışta
  // yalnızca kendi yüksekliği kadar boş yer tutar. Başlık kaldırıldığı için
  // çubuk en baştan yapışık konumunda durur ve kaydırma başladığında alt
  // kenarı belirginleşir.
  const [scrollY] = useState(() => new Animated.Value(0));
  const [barHeight, setBarHeight] = useState(128);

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

  const renderCoinChip = () => (
    <CoinBalanceChip
      coins={coinWallet?.totalCoins ?? null}
      onPress={() => setCoinSheetOpen(true)}
    />
  );

  // SIGO STAR kartları akıştan kaldırıldı; giriş noktası başlıktaki düğme.
  const renderStarAction = () => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('star.featured.title')}
      hitSlop={8}
      onPress={() => router.push('/star')}
      style={styles.iconButtonQuiet}
    >
      <Ionicons name="star" size={19} color={STAR_GOLD} />
    </Pressable>
  );

  // Başlık düğmeleri tek boyutta (40×40) durur; coin çipi de aynı yükseklikte
  // olduğundan üst çubuk tek çizgide hizalanır.
  const renderQuickActions = () => (
    <View style={styles.actionGroup}>
      {viewMode === 'feed' ? (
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('wealth.title')}
        hitSlop={8}
        onPress={() => router.push('/wealth')}
        style={styles.iconButtonQuiet}
      >
        <Ionicons name="trophy-outline" size={19} color={colors.text} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('wealth.tab.gifts')}
        hitSlop={8}
        onPress={() => router.push({ pathname: '/wealth', params: { tab: 'gifts' } })}
        style={styles.iconButtonQuiet}
      >
        <Ionicons name="gift-outline" size={19} color={colors.text} />
      </Pressable>
      {viewMode === 'list' ? (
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
          { mode: 'feed' as const, label: t('feed.tabLabel'), icon: 'grid-outline' as const },
          { mode: 'list' as const, label: t('maps.listView'), icon: 'people-outline' as const },
        ]
      ).map(({ mode, label, icon }) => {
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

  const renderSearch = () => (
    <View style={styles.searchBox}>
      <Ionicons name="search-outline" size={17} color={colors.muted} />
      <TextInput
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
    </View>
  );

  // Ülke çipleri ile etkin filtreler tek sırada: ayrı bir satır yer kaplamasın.
  const renderChips = () => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: spacing.sm, alignItems: 'center', paddingRight: spacing.xl }}
    >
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
      {countryRail.map(({ country }) => {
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
      {filters.onlineOnly ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('discover.clear')}
          onPress={() => setFilters((prev) => ({ ...prev, onlineOnly: false }))}
          style={styles.filterChip}
        >
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success }} />
          <AppText variant="small">{t('discover.online')}</AppText>
          <Ionicons name="close" size={11} color={colors.muted} />
        </Pressable>
      ) : null}
      {filters.minPrice !== MIN_PRICE_PER_MINUTE || filters.maxPrice !== MAX_PRICE_PER_MINUTE ? (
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
      {isVip && filters.languageCodes.length > 0 ? (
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
      {isVip && (filters.minAge !== null || filters.maxAge !== null) ? (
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
      {isVip && filters.videoReady ? (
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
      {!isVip ? (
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
    <Screen padded={false}>
      {viewMode === 'feed' ? (
        <>
          <View style={styles.feedHeader}>
            <View style={styles.headerActionRow}>
              <View style={styles.brandRow}>
                {/* Açık zeminde koyu, koyu zeminde beyaz logo; her temada tok görünür. */}
                <Image
                  source={SIGO_LOGO}
                  style={styles.brandLogo}
                  contentFit="contain"
                  tintColor={mode === 'dark' ? '#FFFFFF' : colors.text}
                />
              </View>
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
            <DiscoverFeedPane />
          </View>
        </>
      ) : (
        <View style={{ flex: 1 }}>
          {/* Kontrol çubuğu ekranın üstünde sabit durur; akışta yalnızca
              yüksekliği kadar boşluk bırakır. */}
          <View
            style={styles.stickyBar}
            onLayout={(event) => {
              const measured = Math.ceil(event.nativeEvent.layout.height);
              setBarHeight((prev) => (Math.abs(prev - measured) > 1 ? measured : prev));
            }}
          >
            <View style={styles.stickyBarInner}>
              <View style={styles.headerActionRow}>
                {renderTabs()}
                <View style={styles.actionGroup}>
                  {renderStarAction()}
                  {renderCoinChip()}
                </View>
              </View>
              <View style={styles.headerActionRow}>
                <View style={{ flex: 1 }}>{renderSearch()}</View>
                {renderQuickActions()}
              </View>
              {renderChips()}
            </View>
            <Animated.View style={[styles.stickyBarEdge, { opacity: barEdgeOpacity }]} />
          </View>

          <View style={{ flex: 1 }}>
            <FlatList
              data={rows}
              keyExtractor={(item) => item.map((entry) => entry.id).join('_')}
              renderItem={({ item }) => (
                <DiscoverRow
                  item={item}
                  onOpen={handleOpenProfile}
                  onCall={handleCall}
                  onReport={handleReport}
                />
              )}
              onScroll={handleListScroll}
              scrollEventThrottle={16}
              ListHeaderComponent={
                // Yapışkan çubuğun akıştaki yeri
                <View style={{ height: barHeight }} />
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
              onEndReachedThreshold={0.4}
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
}));

function priorityRank(code: string): number {
  const index = PRIORITY_COUNTRIES.indexOf(code);
  return index === -1 ? PRIORITY_COUNTRIES.length : index;
}
