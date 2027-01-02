import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { WelcomeCardBadge } from '@/features/calls/components/WelcomeCardBadge';
import { useWelcomeCardHolder } from '@/features/calls/welcomeCardHolders';
import { useFeature } from '@/features/featureControls';
import { openGoLive, openLive } from '@/features/lives/goLive';
import { LivePkLeaderboardButton } from '@/features/lives/LivePkLeaderboard';
import { LivePreview } from '@/features/lives/LivePreview';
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

/** Küçük pencere oranı (en / boy): yatay, kompakt kart. */
const WINDOW_ASPECT = 1.32;
/** Marka gradyanı: "Yayın aç" ve boş durum çağrıları diğer yüzeylerle aynı. */
const BRAND_GRADIENT = ['#7C3AED', '#DB2777'] as const;
/** Canlı yayın işareti rengi (tema fark etmez: anlamı "canlı"). */
const LIVE_RED = '#F43F5E';

interface LiveStreamsPaneProps {
  /** Yapışkan Keşfet çubuğunun yüksekliği; liste onun altından başlar. */
  topInset?: number;
  /** Yüzen alt menünün yüksekliği kadar alt boşluk. */
  bottomInset?: number;
  /** Yüzey görünür mü; gizliyken önizleme oynamaz, uyarı okunmuş sayılmaz. */
  visible?: boolean;
}

/** Yayın kimliğinden türetilen kapak rengi; aynı yayın her listede aynı. */
function coverColors(seed: string): [string, string] {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 360;
  }
  const hue = (hash * 7) % 360;
  return [`hsl(${hue}, 46%, 28%)`, `hsl(${(hue + 46) % 360}, 50%, 10%)`];
}

function hostLabel(room: LiveRoom, fallback: string): string {
  const name = room.host?.displayName?.trim();
  if (name) return name;
  const username = room.host?.username?.trim();
  return username ? `@${username}` : fallback;
}

/**
 * "Canlı Yayınlar" yüzeyi: şu an yayında olan odaların küçük pencere
 * ızgarası. Liste liveStore'dan gelir; Realtime ile tazelenir. İlk pencere
 * (özellik açıksa) sessiz canlı önizleme oynatır; pencereye dokunmak yayına
 * bağlanır, üstteki düğme kendi yayınını açar (veya mevcut yayınına döner).
 *
 * Yüzey uygulamanın tema renkleriyle tam ekran kaplar: zemin, metin ve durum
 * kutuları `colors` paletinden gelir; yalnızca yayın kapakları kendi koyu
 * degradesini taşır (üzerlerindeki beyaz yazı okunur kalsın diye).
 */
export function LiveStreamsPane({
  topInset = 0,
  bottomInset = spacing.xl,
  visible = true,
}: LiveStreamsPaneProps) {
  const { t } = useI18n();
  const directoryOn = useFeature('live.directory');
  const startOn = useFeature('live.start');
  const previewOn = useFeature('live.preview');
  const pkOn = useFeature('live.pk');
  const { items, status, unseen } = useLiveDirectory();
  const myLive = useMyLive();
  const [refreshing, setRefreshing] = useState(false);
  const { width: screenWidth } = useWindowDimensions();
  // Telefonda iki, geniş ekranda üç sütun; tek yayın da yarım genişlikte
  // küçük pencere kalır (eskiden satırın tamamına yayılıp devleşiyordu).
  const columns = screenWidth >= 640 ? 3 : 2;
  const tileWidth = Math.max(
    120,
    Math.floor(
      (screenWidth - spacing.md * 2 - spacing.sm * (columns - 1)) / columns
    )
  );
  // Sekme odakta değilken önizleme bağlantısı sökülür; dönünce yeniden kurulur.
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  // Sekme odakta değilken canlı dizine abone olunmaz: arka planda kalan bu
  // yüzey 45 sn'lik dizin yoklamasını ve realtime dinleyicisini ayakta tutmasın.
  useEffect(() => {
    if (!directoryOn || !focused) return undefined;
    void loadLiveDirectory();
    void loadMyLive();
    return subscribeLiveDirectory();
  }, [directoryOn, focused]);

  // Yüzey açıkken başlayan yeni yayınlar doğrudan ızgarada belirir; uyarı
  // sayacı burada birikmez. Geri dönüp bakınca da biriken uyarı söner.
  useEffect(() => {
    if (visible && unseen > 0) markLiveDirectorySeen();
  }, [unseen, visible]);

  // En çok izlenen yayın başta durur: ilk pencere onun önizlemesini taşır.
  const rooms = useMemo(
    () =>
      items
        .filter((room) => room.status === 'live' && !room.isHost)
        .sort(
          (a, b) =>
            b.viewerCount - a.viewerCount ||
            b.giftCoins - a.giftCoins ||
            b.startedAt.localeCompare(a.startedAt)
        ),
    [items]
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    void loadLiveDirectory({ force: true }).finally(() => setRefreshing(false));
  }, []);

  const handleRetry = useCallback(() => {
    void loadLiveDirectory({ force: true });
  }, []);

  const renderItem = useCallback(
    ({ item, index }: { item: LiveRoom; index: number }) => (
      <LiveGridTile
        room={item}
        rank={index}
        width={tileWidth}
        preview={previewOn && focused && visible && index === 0}
      />
    ),
    [focused, previewOn, tileWidth, visible]
  );

  const loading = (status === 'loading' || status === 'idle') && rooms.length === 0;
  const failed = status === 'error' && rooms.length === 0;

  const header = (
    <View style={styles.head}>
      <View style={styles.headLeft}>
        <View style={styles.livePulse}>
          <View style={styles.livePulseDot} />
          <View style={styles.livePulseRing} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="heading" color={colors.text} numberOfLines={1}>
            {t('discover.live.title')}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {t('discover.live.count', { count: rooms.length })}
          </AppText>
        </View>
      </View>
      {pkOn ? <LivePkLeaderboardButton variant="squareTheme" /> : null}
      {startOn ? (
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
          style={({ pressed }) => [styles.startButton, pressed ? { opacity: 0.86 } : null]}
        >
          <LinearGradient
            colors={[...BRAND_GRADIENT]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name={myLive ? 'play' : 'videocam'} size={14} color="#FFFFFF" />
          <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '800' }}>
            {myLive ? t('live.myLive') : t('live.goLive')}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );

  const empty = loading ? (
    <View style={styles.skeletonRow}>
      {Array.from({ length: columns * 2 }, (_, cell) => (
        <View key={cell} style={[styles.skeletonTile, { width: tileWidth }]} />
      ))}
    </View>
  ) : failed ? (
    <View style={styles.stateBox}>
      <View style={styles.stateIcon}>
        <Ionicons name="cloud-offline-outline" size={26} color={colors.muted} />
      </View>
      <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'center' }}>
        {t('discover.live.failed')}
      </AppText>
      <Pressable
        accessibilityRole="button"
        onPress={handleRetry}
        style={({ pressed }) => [styles.primaryPill, pressed ? { opacity: 0.86 } : null]}
      >
        <Ionicons name="refresh" size={14} color={colors.onPrimary} />
        <AppText variant="small" color={colors.onPrimary} style={{ fontWeight: '800' }}>
          {t('common.retry')}
        </AppText>
      </Pressable>
    </View>
  ) : (
    <View style={styles.stateBox}>
      <View style={styles.stateIcon}>
        <Ionicons name="videocam-off-outline" size={26} color={colors.muted} />
      </View>
      <AppText variant="body" color={colors.text} style={{ textAlign: 'center', fontWeight: '700' }}>
        {t('discover.live.emptyTitle')}
      </AppText>
      <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
        {t('discover.live.emptyBody')}
      </AppText>
      {startOn ? (
        <Pressable
          accessibilityRole="button"
          onPress={openGoLive}
          style={({ pressed }) => [styles.startButton, styles.emptyStart, pressed ? { opacity: 0.86 } : null]}
        >
          <LinearGradient
            colors={[...BRAND_GRADIENT]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name="videocam" size={14} color="#FFFFFF" />
          <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '800' }}>
            {t('live.goLive')}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View style={styles.root}>
      <FlatList
        key={`live-grid-${columns}`}
        data={loading || failed ? [] : rooms}
        keyExtractor={liveKey}
        renderItem={renderItem}
        numColumns={columns}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        updateCellsBatchingPeriod={40}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        columnWrapperStyle={styles.column}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.listContent,
          { paddingTop: topInset + spacing.sm, paddingBottom: bottomInset + spacing.xl },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
          />
        }
      />
    </View>
  );
}

function liveKey(room: LiveRoom): string {
  return room.liveId;
}

const LiveGridTile = memo(function LiveGridTile({
  room,
  rank,
  width,
  preview,
}: {
  room: LiveRoom;
  rank: number;
  /** Pencere genişliği; tek yayın bile satırı kaplamaz, küçük pencere kalır. */
  width: number;
  /** Sessiz canlı önizleme bu pencerede oynatılsın mı. */
  preview: boolean;
}) {
  const { t, formatNumber } = useI18n();
  const fallback = t('common.user');
  const hostName = hostLabel(room, fallback);
  const welcomeCard = useWelcomeCardHolder(room.hostId);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('live.watch')} · ${hostName}${
        welcomeCard ? ` · ${t('calls.welcomeCardBadge')}` : ''
      }`}
      onPress={() => openLive(room)}
      style={({ pressed }) => [styles.tile, { width }, pressed ? { opacity: 0.92 } : null]}
    >
      <LinearGradient
        colors={coverColors(`${room.liveId}${rank}`)}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {/* Önizleme kareleri gelene dek kapakta yayıncının profil resmi durur;
          akış bağlanınca video bu katmanın üstünü kaplar. */}
      <View pointerEvents="none" style={styles.coverBackdrop}>
        <View style={styles.coverAvatar}>
          <Avatar
            uri={room.host?.avatarUrl ?? null}
            name={hostName}
            userId={room.hostId}
            size={56}
          />
        </View>
      </View>
      {/* Gerçek akış kapak degradesinin üstünde oynar: bağlantı kurulana dek
          boş kutu görünmez; ses kapalı ve izleyici sayılmaz. */}
      {preview ? <LivePreview live={room} active /> : null}
      <LinearGradient
        colors={['rgba(8,10,16,0)', 'rgba(8,10,16,0.18)', 'rgba(8,10,16,0.86)']}
        locations={[0, 0.48, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View pointerEvents="none" style={styles.tileFrame} />
      <View style={styles.tileTop}>
        <View style={styles.liveTag}>
          <View style={styles.liveTagDot} />
          <AppText variant="small" color="#FFFFFF" style={styles.liveTagText}>
            {t('live.badge')}
          </AppText>
        </View>
        <View style={styles.tileTopRight}>
          {room.pkBattleId ? (
            <View style={styles.pkTag}>
              <Ionicons name="flash" size={9} color="#1B1030" />
              <AppText variant="small" color="#1B1030" style={styles.pkTagText}>
                {t('live.pk')}
              </AppText>
            </View>
          ) : null}
          <View style={styles.viewerPill}>
            <Ionicons name="eye" size={10} color="#FFFFFF" />
            <AppText variant="small" color="#FFFFFF" style={styles.viewerPillText}>
              {formatNumber(room.viewerCount)}
            </AppText>
          </View>
        </View>
      </View>
      <View style={styles.tileBottom} pointerEvents="none">
        <AppText variant="small" color="#FFFFFF" numberOfLines={1} style={styles.tileTitle}>
          {room.title || hostName}
        </AppText>
        <View style={styles.tileHostRow}>
          <Avatar
            uri={room.host?.avatarUrl ?? null}
            name={hostName}
            userId={room.hostId}
            size={18}
          />
          <AppText
            variant="small"
            color="rgba(255,255,255,0.88)"
            numberOfLines={1}
            style={styles.tileHostName}
          >
            {hostName}
          </AppText>
          {room.host?.verified ? (
            <Ionicons name="checkmark-circle" size={11} color="#4CC2FF" />
          ) : null}
          {welcomeCard ? <WelcomeCardBadge size={10} /> : null}
        </View>
      </View>
    </Pressable>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    listContent: {
      paddingHorizontal: spacing.md,
      flexGrow: 1,
      gap: spacing.sm,
    },
    column: {
      gap: spacing.sm,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.xs,
      paddingHorizontal: 2,
    },
    headLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    livePulse: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
    },
    livePulseDot: {
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: LIVE_RED,
      zIndex: 2,
    },
    livePulseRing: {
      position: 'absolute',
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: 'rgba(244,63,94,0.18)',
      borderWidth: 1,
      borderColor: 'rgba(244,63,94,0.45)',
    },
    startButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: spacing.md,
      paddingVertical: 8,
      borderRadius: radius.full,
      overflow: 'hidden',
    },
    emptyStart: {
      marginTop: 2,
    },
    tile: {
      aspectRatio: WINDOW_ASPECT,
      borderRadius: radius.lg,
      overflow: 'hidden',
      padding: spacing.sm,
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceStrong,
    },
    // İnce çerçeve: pencereyi zemininden ayırır.
    tileFrame: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.18)',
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
    tileTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 4,
    },
    tileTopRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    liveTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 6,
      paddingVertical: 2.5,
      borderRadius: radius.full,
      backgroundColor: '#E11D48',
    },
    liveTagDot: {
      width: 5,
      height: 5,
      borderRadius: 3,
      backgroundColor: '#FFFFFF',
    },
    liveTagText: {
      fontSize: 8.5,
      lineHeight: 11.5,
      fontWeight: '800',
      letterSpacing: 0.4,
    },
    viewerPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 6,
      paddingVertical: 2.5,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.5)',
    },
    viewerPillText: {
      fontSize: 9.5,
      lineHeight: 12.5,
      fontWeight: '700',
    },
    pkTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingHorizontal: 5.5,
      paddingVertical: 2.5,
      borderRadius: radius.full,
      backgroundColor: '#FDE047',
    },
    pkTagText: {
      fontSize: 8.5,
      lineHeight: 11.5,
      fontWeight: '800',
    },
    tileBottom: {
      gap: 4,
    },
    tileTitle: {
      fontSize: 12.5,
      lineHeight: 15.5,
      fontWeight: '800',
    },
    tileHostRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    tileHostName: {
      fontSize: 10.5,
      lineHeight: 13.5,
      fontWeight: '700',
      flexShrink: 1,
    },
    skeletonRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    skeletonTile: {
      aspectRatio: WINDOW_ASPECT,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    stateBox: {
      flexGrow: 1,
      minHeight: 280,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.xxl,
    },
    stateIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    primaryPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: 2,
      paddingHorizontal: spacing.lg,
      paddingVertical: 9,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
    },
  })
);
