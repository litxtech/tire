import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { PulseDot } from '@/components/ui/PulseDot';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { AGENCY_PAGE_SIZE, fetchAgencyLeaderboard, fetchAgencyPublicProfile } from '@/features/agencies/api';
import { AgencyPodium } from '@/features/agencies/components/AgencyPodium';
import { AgencyRankCard } from '@/features/agencies/components/AgencyRankCard';
import type { AgencyRankRow, AgencySort } from '@/features/agencies/types';
import { useResetOnLeave } from '@/features/appLayout/useResetOnLeave';
import { profileVisuals, type ProfileVisuals } from '@/features/profile/profileVisuals';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n, type TranslationKey } from '@/i18n';

interface AgencyLeaderboardPaneProps {
  /** Seçili ülke kodu; ülke çipi yoksa null. */
  country: string | null;
  /**
   * Yapışkan Keşfet çubuğunun yüksekliği. Çubuk ekranın üstünde absolute durur,
   * bu panel ise onun altında akışa 0'dan başlar; boşluk verilmezse arama kutusu,
   * çipler ve ilk ajans kartı çubuğun altında kalır.
   */
  topInset?: number;
  /** Yüzen alt menünün yüksekliği kadar alt boşluk; son kart menüde kalmasın. */
  bottomInset?: number;
  /** Yüzey görünür mü; görünürken ve uygulama açıkken liste kendiliğinden tazelenir. */
  active?: boolean;
  /** Liste kaydırılırken ofseti üst ekrana iletir (çekmece aç/kapa). */
  onListScroll?: (y: number) => void;
  /** Parmak kalkınca/momentum bitince son ofset: çekmece kesin kararını üst ekran verir. */
  onListScrollEnd?: (y: number) => void;
  /** Değeri her değiştiğinde liste başa alınır (sekme çubuğundan başa dönüş). */
  scrollTopSignal?: number;
}

const CREATOR_STEPS = [5, 20] as const;
const TEAM_STEPS = [3, 10] as const;
/** Canlı tazeleme aralığı: sıralama tüm zamanlar olduğundan kısa aralık yeterli. */
const LIVE_REFRESH_MS = 20_000;

const SORT_OPTIONS: {
  key: AgencySort;
  icon: 'flash-outline' | 'time-outline' | 'logo-bitcoin';
  label: TranslationKey;
}[] = [
  { key: 'score', icon: 'flash-outline', label: 'discover.agencies.sortScore' },
  { key: 'minutes', icon: 'time-outline', label: 'discover.agencies.sortMinutes' },
  { key: 'coins', icon: 'logo-bitcoin', label: 'discover.agencies.sortCoins' },
];

const SORT_NOTE: Record<AgencySort, TranslationKey> = {
  score: 'discover.agencies.sortedByScore',
  minutes: 'discover.agencies.sortedByMinutes',
  coins: 'discover.agencies.sortedByCoins',
};

function useVisual(): ProfileVisuals {
  const { mode } = useTheme();
  return profileVisuals(mode);
}

function clockLabel(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * Ajanslar sıralaması paneli: tüm zamanlar, sıfırlama yok.
 * Sıralama ölçütü (şart sayısı / dakika / coin) ve filtreler sunucuda
 * uygulanır; istemci yalnızca sayfaları alt alta ekler, asla yeniden sıralamaz.
 * Panel görünürken 20 saniyede bir sessizce tazelenir; ilk üç ajans podyumda
 * çizilir, kalanlar listede devam eder.
 */
export function AgencyLeaderboardPane({
  country,
  topInset = 0,
  bottomInset = spacing.xl,
  active = true,
  onListScroll,
  onListScrollEnd,
  scrollTopSignal = 0,
}: AgencyLeaderboardPaneProps) {
  const { t } = useI18n();
  const router = useRouter();
  const visual = useVisual();
  const listRef = useRef<FlatList<AgencyRankRow>>(null);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [minCreators, setMinCreators] = useState(0);
  const [minTeam, setMinTeam] = useState(0);
  const [recentOnly, setRecentOnly] = useState(false);
  const [sort, setSort] = useState<AgencySort>('score');
  const [asOf, setAsOf] = useState<string | null>(null);
  const [focused, setFocused] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setAppActive(state === 'active'));
    return () => sub.remove();
  }, []);

  const queryKey = [
    country ?? '*',
    search.toLowerCase(),
    minCreators,
    minTeam,
    recentOnly ? 1 : 0,
    sort,
  ].join('|');

  const [data, setData] = useState<{ key: string; rows: AgencyRankRow[]; total: number }>({
    key: '',
    rows: [],
    total: 0,
  });
  const [busy, setBusy] = useState<'idle' | 'more' | 'refresh'>('idle');
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const offsetRef = useRef(0);
  // Filtre değişince gelen eski cevapları yok saymak için istek sürümü.
  const epochRef = useRef(0);
  const liveBusyRef = useRef(false);

  const rows = data.key === queryKey ? data.rows : [];
  const total = data.key === queryKey ? data.total : 0;
  const hasMore = rows.length < total;
  // Yeni sorgu için istek sürdüğü sürece data.key farklıdır; ayrı bir
  // "loading" durumu tutmaya gerek kalmaz (etkide senkron setState yok).
  const firstLoad = data.key !== queryKey;
  const failed = errorKey === queryKey;
  const filtering =
    search.length > 0 || minCreators > 0 || minTeam > 0 || recentOnly;
  const listRows = rows.length > 3 ? rows.filter((row) => row.rank > 3) : [];

  const buildQuery = useCallback(
    (offset: number, limit: number = AGENCY_PAGE_SIZE) => ({
      search: search || null,
      countries: country ? [country] : null,
      minCreators,
      minTeam,
      recentOnly,
      sort,
      limit,
      offset,
    }),
    [country, minCreators, minTeam, recentOnly, search, sort]
  );

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadMore = useCallback(async () => {
    if (hasMore === false || busy === 'more') return;
    const epoch = epochRef.current;
    setBusy('more');
    try {
      const page = await fetchAgencyLeaderboard(buildQuery(offsetRef.current), { force: true });
      if (epoch !== epochRef.current) return;
      offsetRef.current = page.offset + page.rows.length;
      setAsOf(page.asOf);
      setData((prev) => ({
        key: queryKey,
        rows: prev.key === queryKey ? [...prev.rows, ...page.rows] : page.rows,
        total: page.total,
      }));
    } catch {
      // Sayfa hatasında liste boşalmasın; kullanıcı yeniden deneyebilir.
    } finally {
      if (epoch === epochRef.current) setBusy('idle');
    }
  }, [buildQuery, busy, hasMore, queryKey]);

  const refresh = useCallback(async () => {
    const epoch = epochRef.current;
    setBusy('refresh');
    try {
      const page = await fetchAgencyLeaderboard(buildQuery(0), { force: true });
      if (epoch !== epochRef.current) return;
      offsetRef.current = page.offset + page.rows.length;
      setErrorKey(null);
      setAsOf(page.asOf);
      setData({ key: queryKey, rows: page.rows, total: page.total });
    } catch {
      if (epoch === epochRef.current) setErrorKey(queryKey);
    } finally {
      if (epoch === epochRef.current) setBusy('idle');
    }
  }, [buildQuery, queryKey]);

  useEffect(() => {
    const epoch = ++epochRef.current;
    offsetRef.current = 0;
    fetchAgencyLeaderboard(buildQuery(0))
      .then((page) => {
        if (epoch !== epochRef.current) return;
        offsetRef.current = page.offset + page.rows.length;
        setErrorKey(null);
        setAsOf(page.asOf);
        setData({ key: queryKey, rows: page.rows, total: page.total });
      })
      .catch(() => {
        if (epoch === epochRef.current) setErrorKey(queryKey);
      });
  }, [buildQuery, queryKey]);

  // Sessiz canlı tazeleme: yüklü sayfa sayısını korur (en fazla 100 satır),
  // sıra ve toplamları günceller, hata olursa eldeki listeye dokunmaz.
  const liveRefresh = useCallback(async () => {
    if (liveBusyRef.current) return;
    const epoch = epochRef.current;
    liveBusyRef.current = true;
    try {
      const limit = Math.min(100, Math.max(AGENCY_PAGE_SIZE, offsetRef.current));
      const page = await fetchAgencyLeaderboard(buildQuery(0, limit), { force: true });
      if (epoch !== epochRef.current) return;
      offsetRef.current = page.offset + page.rows.length;
      setErrorKey(null);
      setAsOf(page.asOf);
      setData({ key: queryKey, rows: page.rows, total: page.total });
    } catch {
      // Canlı tazeleme sessiz başarısız olur; eldeki liste korunur.
    } finally {
      liveBusyRef.current = false;
    }
  }, [buildQuery, queryKey]);
  const liveRefreshRef = useRef(liveRefresh);
  useEffect(() => {
    liveRefreshRef.current = liveRefresh;
  }, [liveRefresh]);

  const liveEnabled = active && focused && appActive;
  const liveRanRef = useRef(false);
  useEffect(() => {
    if (!liveEnabled) return;
    // İlk açılışta normal yükleme zaten sürüyor; yüzeye/uygulamaya dönüşte anında tazele.
    if (liveRanRef.current) void liveRefreshRef.current();
    else liveRanRef.current = true;
    const timer = setInterval(() => void liveRefreshRef.current(), LIVE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [liveEnabled]);

  const openAgency = useCallback(
    (row: AgencyRankRow) => {
      // Kimlik hesabı olmayan ajanslarda username/userId null gelir; vitrin
      // sayfası sahip üyelik üzerinden çözüldüğü için efektif kimlik ve sahip
      // adı yeterli. İkimiz de yoksa dokunuş boşuna rota açmaz.
      const targetId = row.userId || row.ownerUserId;
      const targetName = row.username || row.ownerUsername || row.slug;
      if (!targetId || !targetName) return;
      // Sıralama ajansı anlatır: kart artık ajansın vitrin sayfasını açar.
      // Kişisel profil oradaki "Kişisel profil" yolundan erişilebilir kalır.
      // Dokunuşta yüklenme başlatılır ki sayfa önbellekten çizilsin.
      void fetchAgencyPublicProfile(targetId);
      router.push({
        pathname: '/agencies/[username]',
        params: { username: targetName, id: targetId },
      });
    },
    [router]
  );

  const toggleCreatorStep = (step: number) =>
    setMinCreators((prev) => (prev === step ? 0 : step));
  const toggleTeamStep = (step: number) => setMinTeam((prev) => (prev === step ? 0 : step));
  const clearFilters = useCallback(() => {
    setSearchInput('');
    setSearch('');
    setMinCreators(0);
    setMinTeam(0);
    setRecentOnly(false);
  }, []);
  // Panel bir sekmede yaşıyor: ekrandan ayrılınca unmount olmuyor ve eşikler,
  // son 30 gün seçimi ile arama kullanıcı döndüğünde hâlâ uyguluydu.
  useResetOnLeave(clearFilters);

  // Filtre, sıralama veya arama değişince liste başa döner: yeni ilk üç
  // podyum görünür olur, üstteki çekmece açılır ve arama/filtre kartı
  // çekmecenin altında kalmış bir kart bırakmaz.
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    onListScroll?.(0);
  }, [onListScroll, queryKey]);

  // Sekme çubuğundan başa dönüş: liste yumuşakça başa kayar, çekmece açılır.
  useEffect(() => {
    if (scrollTopSignal <= 0) return;
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    onListScroll?.(0);
  }, [onListScroll, scrollTopSignal]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      onListScroll?.(Math.max(0, event.nativeEvent.contentOffset.y));
    },
    [onListScroll]
  );

  const handleScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      onListScrollEnd?.(Math.max(0, event.nativeEvent.contentOffset.y));
    },
    [onListScrollEnd]
  );

  const controls = (
    <View style={styles.controls}>
      <View style={styles.controlsCard}>
        {/* Kartın üst köşesine doğru eriyen marka tınısı: düz gri kutu yerine
            canlı ama okunabilirliği bozmayan modern bir kontrol yüzeyi. */}
        <LinearGradient
          colors={[colors.accentSoft, 'rgba(0,0,0,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.searchBox}>
          <View style={styles.searchIcon}>
            <Ionicons name="search-outline" size={15} color={colors.accent} />
          </View>
          <TextInput
            placeholder={t('discover.agencies.search')}
            placeholderTextColor={colors.muted}
            value={searchInput}
            onChangeText={setSearchInput}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {searchInput.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('discover.clear')}
              hitSlop={8}
              onPress={() => setSearchInput('')}
            >
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        <SortRail value={sort} onChange={setSort} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.chipScroll}
          contentContainerStyle={styles.chipRow}
        >
          {CREATOR_STEPS.map((step) => (
            <FilterChip
              key={`c${step}`}
              icon="people-outline"
              label={`${step}+ ${t('discover.agencies.creators')}`}
              active={minCreators === step}
              onPress={() => toggleCreatorStep(step)}
            />
          ))}
          {TEAM_STEPS.map((step) => (
            <FilterChip
              key={`t${step}`}
              icon="briefcase-outline"
              label={`${step}+ ${t('discover.agencies.team')}`}
              active={minTeam === step}
              onPress={() => toggleTeamStep(step)}
            />
          ))}
          <FilterChip
            icon="calendar-outline"
            label={t('discover.agencies.recentOnly')}
            active={recentOnly}
            onPress={() => setRecentOnly((prev) => !prev)}
          />
          {filtering ? (
            <FilterChip
              icon="close-outline"
              label={t('discover.clear')}
              active={false}
              onPress={clearFilters}
              quiet
            />
          ) : null}
        </ScrollView>
      </View>
    </View>
  );

  const clock = clockLabel(asOf);
  const liveText = clock ? `${t('discover.agencies.live')} · ${clock}` : t('discover.agencies.live');

  const emptyView =
    failed && rows.length === 0 ? (
      <View style={styles.stateCard}>
        <View style={styles.stateIcon}>
          <Ionicons name="cloud-offline-outline" size={26} color={colors.accent} />
        </View>
        <AppText variant="body" style={styles.emptyTitle}>
          {t('discover.agencies.failed')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => void refresh()}
          style={({ pressed }) => [styles.retry, pressed ? { opacity: 0.86 } : null]}
        >
          <LinearGradient
            colors={visual.brandGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name="refresh-outline" size={14} color={colors.onPrimary} />
          <AppText variant="small" color={colors.onPrimary} style={styles.retryText}>
            {t('common.retry')}
          </AppText>
        </Pressable>
      </View>
    ) : firstLoad ? (
      <View style={styles.stateCard}>
        <View style={styles.stateIcon}>
          <ActivityIndicator color={colors.accent} />
        </View>
        <AppText variant="caption" color={colors.muted}>
          {t('common.loading')}
        </AppText>
      </View>
    ) : rows.length === 0 ? (
      <View style={styles.stateCard}>
        <View style={styles.stateIcon}>
          <Ionicons name="business-outline" size={28} color={colors.accent} />
        </View>
        <AppText variant="body" style={styles.emptyTitle}>
          {filtering ? t('discover.agencies.noMatches') : t('discover.agencies.empty')}
        </AppText>
        <AppText variant="caption" color={colors.muted} style={styles.stateText}>
          {t('discover.agencies.emptyHint')}
        </AppText>
        {filtering ? (
          <Pressable
            accessibilityRole="button"
            onPress={clearFilters}
            style={({ pressed }) => [styles.softButton, pressed ? { opacity: 0.8 } : null]}
          >
            <Ionicons name="close-outline" size={14} color={colors.accent} />
            <AppText variant="small" color={colors.accent} style={styles.retryText}>
              {t('discover.clear')}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    ) : null;

  return (
    <View style={styles.pane}>
      <FlatList
        ref={listRef}
        data={listRows}
        keyExtractor={(item) => item.agencyId}
        contentContainerStyle={[styles.list, { paddingBottom: bottomInset }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={handleScroll}
        onScrollEndDrag={handleScrollEnd}
        onMomentumScrollEnd={handleScrollEnd}
        scrollEventThrottle={16}
        windowSize={7}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        updateCellsBatchingPeriod={40}
        refreshControl={
          <RefreshControl
            refreshing={busy === 'refresh'}
            onRefresh={() => void refresh()}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (hasMore) void loadMore();
        }}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            {/* Çekmecenin kapladığı kadar boşluk: çekmece açıkken arama/sıralama
                kartı onun altından başlar; aşağı kaydırınca hem çekmece hem bu
                kart listenin akışıyla yukarı süzülüp ekrandan çıkar. */}
            {topInset > 0 ? <View style={{ height: topInset }} /> : null}
            {controls}
            {rows.length > 0 ? (
              <View style={styles.header}>
                <AgencyPodium rows={rows} sort={sort} onOpen={openAgency} />
                <View style={styles.headerNoteRow}>
                  <AppText variant="small" color={colors.muted} numberOfLines={1} style={styles.headerNote}>
                    {filtering
                      ? `${total} ${t('discover.surface.agencies').toLowerCase()}`
                      : t(SORT_NOTE[sort])}
                  </AppText>
                  <View style={styles.livePill}>
                    <PulseDot size={6} color={colors.success} />
                    <AppText variant="small" color={colors.muted} numberOfLines={1} style={styles.liveText}>
                      {liveText}
                    </AppText>
                  </View>
                </View>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={emptyView ?? undefined}
        ListFooterComponent={
          busy === 'more' ? (
            <View style={styles.footer}>
              <ActivityIndicator size="small" color={colors.accent} />
            </View>
          ) : undefined
        }
        renderItem={({ item }) => <AgencyRankCard row={item} onPress={() => openAgency(item)} />}
      />
    </View>
  );
}

/** Sıralama ölçütü rayı: seçili ölçüt markanın gradyanıyla dolar. */
function SortRail({ value, onChange }: { value: AgencySort; onChange: (next: AgencySort) => void }) {
  const { t } = useI18n();
  const visual = useVisual();
  return (
    <View style={styles.sortRail}>
      {SORT_OPTIONS.map((option) => {
        const on = option.key === value;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(option.key)}
            style={({ pressed }) => [
              styles.sortTab,
              on ? styles.sortTabActive : pressed ? { opacity: 0.7 } : null,
            ]}
          >
            {on ? (
              <LinearGradient
                colors={visual.brandGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            <Ionicons
              name={option.icon}
              size={14}
              color={on ? colors.onPrimary : colors.muted}
            />
            <AppText
              variant="small"
              color={on ? colors.onPrimary : colors.textSecondary}
              numberOfLines={1}
              style={styles.sortLabel}
            >
              {t(option.label)}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

type ChipIcon = 'people-outline' | 'briefcase-outline' | 'calendar-outline' | 'close-outline';

function FilterChip({
  label,
  icon,
  active,
  onPress,
  quiet,
}: {
  label: string;
  icon?: ChipIcon;
  active: boolean;
  onPress: () => void;
  quiet?: boolean;
}) {
  const ink = active ? colors.accent : quiet ? colors.muted : colors.textSecondary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active ? styles.chipActive : null,
        quiet ? styles.chipQuiet : null,
        pressed ? { opacity: 0.8 } : null,
      ]}
    >
      {icon ? <Ionicons name={icon} size={12} color={ink} /> : null}
      <AppText
        variant="small"
        color={ink}
        style={{ fontWeight: active ? '700' : '600' }}
        numberOfLines={1}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    pane: {
      flex: 1,
    },
    list: {
      paddingHorizontal: spacing.md,
      paddingTop: 0,
      paddingBottom: spacing.xl,
      gap: spacing.sm,
      flexGrow: 1,
    },
    listHeader: {
      gap: spacing.sm,
    },
    controls: {
      paddingTop: 0,
      paddingBottom: spacing.xs,
    },
    controlsCard: {
      gap: spacing.sm,
      padding: spacing.sm + 2,
      borderRadius: radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      overflow: 'hidden',
      shadowColor: '#000000',
      shadowOpacity: 0.08,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingStart: 6,
      paddingEnd: spacing.md,
      height: 44,
      borderRadius: radius.full,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    searchIcon: {
      width: 30,
      height: 30,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
    },
    searchInput: {
      flex: 1,
      fontSize: 15,
      color: colors.text,
      paddingVertical: 0,
    },
    sortRail: {
      flexDirection: 'row',
      gap: 3,
      padding: 4,
      borderRadius: radius.full,
      backgroundColor: colors.background,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    sortTab: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 8,
      paddingHorizontal: 4,
      borderRadius: radius.full,
      overflow: 'hidden',
    },
    sortTabActive: {
      backgroundColor: colors.surfaceStrong,
      elevation: 2,
      shadowColor: '#000000',
      shadowOpacity: 0.14,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
    },
    sortLabel: {
      fontWeight: '700',
      flexShrink: 1,
    },
    chipScroll: {
      flexGrow: 0,
    },
    chipRow: {
      gap: spacing.xs + 2,
      alignItems: 'center',
      paddingRight: spacing.sm,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: spacing.sm + 3,
      paddingVertical: 7,
      borderRadius: radius.full,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    chipActive: {
      borderColor: colors.accent,
      backgroundColor: colors.accentSoft,
    },
    chipQuiet: {
      borderColor: 'transparent',
      backgroundColor: 'transparent',
    },
    header: {
      gap: spacing.sm,
    },
    headerNoteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingTop: 2,
      paddingHorizontal: 2,
    },
    headerNote: {
      flex: 1,
    },
    livePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    liveText: {
      fontWeight: '700',
    },
    stateCard: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      marginTop: spacing.xs,
      paddingVertical: spacing.xl,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    stateIcon: {
      width: 56,
      height: 56,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
      marginBottom: spacing.xs,
    },
    stateText: {
      textAlign: 'center',
    },
    emptyTitle: {
      fontWeight: '700',
      textAlign: 'center',
    },
    retry: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.lg,
      paddingVertical: 9,
      borderRadius: radius.full,
      overflow: 'hidden',
    },
    retryText: {
      fontWeight: '700',
    },
    softButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.lg,
      paddingVertical: 8,
      borderRadius: radius.full,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.accent,
      backgroundColor: colors.accentSoft,
    },
    footer: {
      paddingVertical: spacing.md,
      alignItems: 'center',
    },
  })
);
