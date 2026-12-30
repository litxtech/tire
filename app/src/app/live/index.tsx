import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { radius, spacing } from '@/constants/theme';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { openGoLive, openLive } from '@/features/lives/goLive';
import { LivePkLeaderboardButton } from '@/features/lives/LivePkLeaderboard';
import {
  loadLiveDirectory,
  loadMyLive,
  markLiveDirectorySeen,
  subscribeLiveDirectory,
  useLiveDirectory,
  useMyLive,
} from '@/features/lives/liveStore';
import type { LiveRoom } from '@/features/lives/types';
import { useI18n } from '@/i18n';

const SHELL = '#080A0D';
type LiveSort = 'popular' | 'new';

/**
 * Canlı yayın lobisi. TikTok'un LIVE sekmeni örnek alır: üstte açık yayın
 * sayacı ve sıralama, altında öne çıkan tek büyük kart, onun altında iki
 * sütunlu dikey kart ızgarası. Kartlar yayın kartının gerçek verisini
 * (başlık, açıklama, izleyici, PK) gösterir; sahte önizleme yoktur.
 */
function LiveBrowseScreen() {
  const { t, formatNumber } = useI18n();
  const insets = useSafeAreaInsets();
  const { items, status, unseen, reload } = useLiveDirectory();
  const myLive = useMyLive();
  const pkOn = useFeature('live.pk');
  const [sort, setSort] = useState<LiveSort>('popular');
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    void loadLiveDirectory();
    void loadMyLive();
    return subscribeLiveDirectory();
  }, []);

  // Canlı lobisi görüldüğünde biriken "yeni yayın" uyarısı söner.
  useEffect(() => {
    if (unseen > 0) markLiveDirectorySeen();
  }, [unseen]);

  const rooms = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const visible = items.filter((room) => {
      if (room.status !== 'live') return false;
      // Kendi yayını listede kart olmaz; sağ üstteki düğme onu zaten taşır.
      if (room.isHost) return false;
      if (!needle) return true;
      const haystack = [
        room.title,
        room.description ?? '',
        room.host?.displayName ?? '',
        room.host?.username ?? '',
      ]
        .join(' ')
        .toLocaleLowerCase();
      return haystack.includes(needle);
    });
    if (sort === 'new') {
      return [...visible].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    }
    return [...visible].sort((a, b) => b.viewerCount - a.viewerCount);
  }, [items, query, sort]);

  const featured = rooms[0] ?? null;
  const grid = rooms.slice(1);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await reload(true).catch(() => undefined);
    if (mounted.current) setRefreshing(false);
  }, [reload]);

  // Kart çizici referansı sabit: arama yazmak gibi ekran içi değişimler tüm
  // görünür yayın kartlarını yeniden çizmez.
  const renderTile = useCallback(
    ({ item, index }: { item: LiveRoom; index: number }) => (
      <LiveTile room={item} viewers={formatNumber(item.viewerCount)} rank={index + 2} />
    ),
    [formatNumber]
  );

  const totalViewers = useMemo(
    () => rooms.reduce((sum, room) => sum + room.viewerCount, 0),
    [rooms]
  );

  // Izgara boşken gösterilecek tek şey: yüklenme iskeleti ya da anlatım.
  let listEmpty: ReactElement | undefined;
  if (!rooms.length) {
    if (status === 'loading') {
      listEmpty = (
        <View style={styles.skeletonGrid}>
          <View style={styles.skeleton} />
          <View style={styles.skeleton} />
        </View>
      );
    } else {
      listEmpty = <LiveEmptyState searching={Boolean(query)} onClear={() => setQuery('')} />;
    }
  }

  return (
    <View style={styles.shell}>
      <StatusBar style="light" />

      <View style={[styles.head, { paddingTop: insets.top + spacing.md }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.iconButton}
        >
          <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
        </Pressable>
        <View style={styles.headTitleWrap}>
          <AppText variant="title" color="#FFFFFF" style={styles.headTitle}>
            {t('live.title')}
          </AppText>
          {rooms.length ? (
            <AppText variant="small" color="rgba(255,255,255,0.6)">
              {t('live.onlineNow', { count: rooms.length, viewers: formatNumber(totalViewers) })}
            </AppText>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={myLive ? t('live.myLive') : t('live.goLive')}
          onPress={() => {
            if (myLive) {
              openLive(myLive);
              return;
            }
            openGoLive();
          }}
          style={({ pressed }) => [styles.goPill, pressed ? { opacity: 0.9 } : null]}
        >
          <LinearGradient
            colors={['#7C3AED', '#DB2777']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name={myLive ? 'play' : 'videocam'} size={14} color="#FFFFFF" />
          <AppText variant="small" color="#FFFFFF" style={styles.goPillText}>
            {myLive ? t('live.myLive') : t('live.goLive')}
          </AppText>
        </Pressable>
      </View>

      <View style={styles.toolbar}>
        <View style={styles.searchRow}>
          <Ionicons name="search" size={15} color="rgba(255,255,255,0.55)" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('live.searchPlaceholder')}
            placeholderTextColor="rgba(255,255,255,0.45)"
            maxLength={40}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              onPress={() => setQuery('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.5)" />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.chips}>
          <SortChip
            label={t('live.sortPopular')}
            icon="flame"
            active={sort === 'popular'}
            onPress={() => setSort('popular')}
          />
          <SortChip
            label={t('live.sortNew')}
            icon="time-outline"
            active={sort === 'new'}
            onPress={() => setSort('new')}
          />
          {pkOn ? <LivePkLeaderboardButton variant="pillDark" /> : null}
        </View>
      </View>

      <FlatList
        data={grid}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={[styles.grid, { paddingBottom: insets.bottom + spacing.xxl }]}
        keyExtractor={(room) => room.liveId}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor="#FFFFFF"
          />
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        updateCellsBatchingPeriod={60}
        removeClippedSubviews={Platform.OS === 'android'}
        ListHeaderComponent={
          featured ? (
            <LiveFeatureCard room={featured} viewers={formatNumber(featured.viewerCount)} />
          ) : undefined
        }
        ListEmptyComponent={listEmpty}
        renderItem={renderTile}
      />
    </View>
  );
}

function SortChip({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.chip, active ? styles.chipActive : null]}
    >
      <Ionicons name={icon} size={12} color={active ? '#FFFFFF' : 'rgba(255,255,255,0.62)'} />
      <AppText variant="small" color={active ? '#FFFFFF' : 'rgba(255,255,255,0.62)'} style={styles.chipText}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Öne çıkan yayın: tam genişlik, yatay kart. */
function LiveFeatureCard({ room, viewers }: { room: LiveRoom; viewers: string }) {
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('live.watch')}
      onPress={() => openLive(room)}
      style={({ pressed }) => [styles.feature, pressed ? { opacity: 0.92 } : null]}
    >
      <LinearGradient
        colors={coverColors(room.liveId)}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.coverBackdrop}>
        <View style={styles.coverAvatar}>
          <Avatar
            uri={room.host?.avatarUrl ?? null}
            name={room.host?.displayName ?? null}
            userId={room.hostId}
            size={64}
          />
        </View>
      </View>
      <View style={styles.featureTop}>
        <LiveBadge />
        <View style={styles.pillDark}>
          <Ionicons name="eye" size={11} color="#FFFFFF" />
          <AppText variant="small" color="#FFFFFF" style={styles.pillText}>
            {viewers}
          </AppText>
        </View>
      </View>
      <View style={styles.featureBottom}>
        <Avatar
          uri={room.host?.avatarUrl ?? null}
          name={room.host?.displayName ?? null}
          userId={room.hostId}
          size={44}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.featureNameRow}>
            <AppText variant="heading" color="#FFFFFF" numberOfLines={1} style={styles.strong}>
              {room.host?.displayName ?? t('common.user')}
            </AppText>
            {room.host?.verified ? (
              <Ionicons name="checkmark-circle" size={14} color="#4CC2FF" />
            ) : null}
            {room.pkBattleId ? <PkTag label={t('live.pk')} /> : null}
          </View>
          <AppText variant="caption" color="rgba(255,255,255,0.92)" numberOfLines={1} style={styles.strong}>
            {room.title}
          </AppText>
          {room.description ? (
            <AppText variant="small" color="rgba(255,255,255,0.68)" numberOfLines={2}>
              {room.description}
            </AppText>
          ) : null}
        </View>
        <View style={styles.featureAction}>
          <Ionicons name="play" size={16} color="#FFFFFF" />
        </View>
      </View>
    </Pressable>
  );
}

/** Izgara kartı: dikey kapak, rozetler ve yayıncı şeridi. */
function LiveTile({ room, viewers, rank }: { room: LiveRoom; viewers: string; rank: number }) {
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('live.watch')}
      onPress={() => openLive(room)}
      style={({ pressed }) => [styles.tile, pressed ? { opacity: 0.92 } : null]}
    >
      <LinearGradient
        colors={coverColors(`${room.liveId}${rank}`)}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.coverBackdrop}>
        <View style={styles.coverAvatar}>
          <Avatar
            uri={room.host?.avatarUrl ?? null}
            name={room.host?.displayName ?? null}
            userId={room.hostId}
            size={48}
          />
        </View>
      </View>
      <View style={styles.tileTop}>
        <LiveBadge />
        <View style={styles.pillDark}>
          <Ionicons name="eye" size={11} color="#FFFFFF" />
          <AppText variant="small" color="#FFFFFF" style={styles.pillText}>
            {viewers}
          </AppText>
        </View>
      </View>
      {room.pkBattleId ? (
        <View style={styles.tilePk} pointerEvents="none">
          <PkTag label={t('live.pk')} />
        </View>
      ) : null}
      <View style={styles.tileBottom}>
        <AppText variant="caption" color="#FFFFFF" numberOfLines={2} style={styles.tileTitle}>
          {room.title}
        </AppText>
        <View style={styles.tileHostRow}>
          <Avatar
            uri={room.host?.avatarUrl ?? null}
            name={room.host?.displayName ?? null}
            userId={room.hostId}
            size={24}
          />
          <AppText variant="small" color="rgba(255,255,255,0.86)" numberOfLines={1} style={styles.strong}>
            {room.host?.displayName ?? t('common.user')}
          </AppText>
          {room.host?.verified ? (
            <Ionicons name="checkmark-circle" size={12} color="#4CC2FF" />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function LiveBadge() {
  const { t } = useI18n();
  return (
    <View style={styles.liveTag}>
      <View style={styles.liveDot} />
      <AppText variant="small" color="#FFFFFF" style={styles.liveTagText}>
        {t('live.badge')}
      </AppText>
    </View>
  );
}

function PkTag({ label }: { label: string }) {
  return (
    <View style={styles.pkTag}>
      <Ionicons name="flash" size={10} color="#1B1030" />
      <AppText variant="small" color="#1B1030" style={styles.pkTagText}>
        {label}
      </AppText>
    </View>
  );
}

/**
 * Kapak rengi yayın kimliğinden türetilir: aynı yayın her listede aynı
 * görünür, ekran rastgele değil tutarlı kalır.
 */
function coverColors(seed: string): [string, string] {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 360;
  }
  const hue = (hash * 7) % 360;
  return [`hsl(${hue}, 42%, 26%)`, `hsl(${(hue + 46) % 360}, 48%, 9%)`];
}

function LiveEmptyState({ searching, onClear }: { searching: boolean; onClear: () => void }) {
  const { t } = useI18n();
  if (searching) {
    return (
      <View style={styles.empty}>
        <Ionicons name="search-outline" size={34} color="rgba(255,255,255,0.5)" />
        <AppText variant="body" color="rgba(255,255,255,0.84)">
          {t('live.emptySearch')}
        </AppText>
        <Pressable accessibilityRole="button" onPress={onClear} style={styles.clearSearch}>
          <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '800' }}>
            {t('live.clearSearch')}
          </AppText>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={styles.empty}>
      <Ionicons name="videocam-off-outline" size={34} color="rgba(255,255,255,0.5)" />
      <AppText variant="body" color="rgba(255,255,255,0.84)">
        {t('live.empty')}
      </AppText>
      <AppText variant="caption" color="rgba(255,255,255,0.54)" style={styles.emptyHint}>
        {t('live.emptyHint')}
      </AppText>
    </View>
  );
}

export default function LiveBrowseRoute() {
  return (
    <FeatureGuard feature="live.directory">
      <LiveBrowseScreen />
    </FeatureGuard>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: SHELL,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  headTitleWrap: {
    flex: 1,
    gap: 1,
  },
  headTitle: {
    fontWeight: '800',
  },
  goPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
    height: 34,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  goPillText: {
    fontWeight: '800',
  },
  toolbar: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    paddingVertical: 0,
  },
  chips: {
    flexDirection: 'row',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  chipActive: {
    backgroundColor: 'rgba(124,58,237,0.9)',
    borderColor: 'rgba(219,39,119,0.7)',
  },
  chipText: {
    fontWeight: '800',
  },
  grid: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  gridRow: {
    gap: spacing.sm,
  },
  feature: {
    height: 168,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'space-between',
  },
  coverBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverAvatar: {
    padding: 4,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  featureTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  featureBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  featureNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  featureAction: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.36)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  tile: {
    flex: 1,
    height: 208,
    padding: spacing.sm,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'space-between',
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  tilePk: {
    position: 'absolute',
    top: 40,
    left: spacing.sm,
  },
  tileBottom: {
    gap: 6,
  },
  tileHostRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tileTitle: {
    lineHeight: 17,
    fontWeight: '700',
  },
  strong: {
    fontWeight: '800',
  },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: 'rgba(239,68,68,0.92)',
  },
  liveTagText: {
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#FFFFFF',
  },
  pillDark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.46)',
  },
  pillText: {
    fontWeight: '700',
  },
  pkTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: '#F6E3B4',
  },
  pkTagText: {
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  skeletonGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  skeleton: {
    flex: 1,
    height: 208,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xxl,
  },
  emptyHint: {
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },
  clearSearch: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
});
