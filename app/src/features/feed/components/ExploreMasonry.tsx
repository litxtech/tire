import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type RefObject,
} from 'react';
import {
  Alert,
  AppState,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
  useWindowDimensions,
  type ListRenderItemInfo,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { PulseDot } from '@/components/ui/PulseDot';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, themedStyles } from '@/constants/theme';
import { callErrorMessage } from '@/features/calls/api';
import { useCall } from '@/features/calls/CallContext';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import type { IdentityBadge } from '@/features/profile/identityBadges';
import { useVipFlags } from '@/features/vip/flagsCache';
import { VIP_COLORS } from '@/features/vip/vipTheme';
import { useI18n } from '@/i18n';
import type { FeedPost } from '../types';
import { videoDurationLabel } from './FeedGrid';

const COLUMNS = 2;
const GAP = 10;
const H_PADDING = 12;
const PIN_RADIUS = 16;
/** İki sütunlu akışta pencereler eşit; dikey videoyu andıran oran. */
const TILE_RATIO = 1.25;
const PREVIEW_COUNT = 3;
const PREVIEW_CANDIDATES = 12;
const PREVIEW_HOLD_MS = 500;
const SCRIM_COLORS = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.86)'] as const;
const GOLD_PILL = ['#FFF4C7', '#FFD34D', '#F2A400'] as const;
const GOLD_INK = '#3A2200';

/** Sessiz önizleme: kısa süre oynar, başa sarıp yerinde bekler. */
function PinVideoPreview({ uri, seconds }: { uri: string; seconds: number }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = true;
    instance.loop = false;
    instance.bufferOptions = { preferredForwardBufferDuration: 3, minBufferForPlayback: 1 };
  });

  useEffect(() => {
    player.play();
    return () => {
      player.pause();
    };
  }, [player]);

  useEffect(() => {
    const timer = setTimeout(() => {
      player.pause();
      player.currentTime = 0;
    }, Math.max(1, seconds) * 1000);
    return () => clearTimeout(timer);
  }, [player, seconds]);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      nativeControls={false}
      contentFit="cover"
      pointerEvents="none"
    />
  );
}

const keyExtractor = (post: FeedPost) => post.id;

const RowSeparator = () => <View style={{ height: GAP }} />;

const Pin = memo(function Pin({
  post,
  width,
  active,
  busy,
  identity,
  previewSeconds,
  onPress,
  onLike,
  onComment,
  onGift,
  adminEnabled,
  onAdminPress,
}: {
  post: FeedPost;
  width: number;
  active: boolean;
  busy: boolean;
  identity?: IdentityBadge;
  previewSeconds: number;
  onPress: (post: FeedPost) => void;
  onLike: (post: FeedPost) => void;
  onComment: (post: FeedPost) => void;
  onGift: (post: FeedPost) => void;
  adminEnabled?: boolean;
  onAdminPress?: (post: FeedPost) => void;
}) {
  const { t, language, formatNumber } = useI18n();
  const { startCall } = useCall();
  const vipFlags = useVipFlags(post.userId);
  const isVip = vipFlags.showBadge;
  const callEnabled = useFeature('discover.card_call');
  const likeEnabled = useFeature('post.like');
  const commentEnabled = useFeature('post.comment');
  const giftEnabled = useFeature('post.gift');
  const media = post.media[0];
  if (!media) return null;
  const country = getCountry(identity?.countryCode);
  const pricePerMinute = identity?.pricePerMinute ?? null;
  const isVideo = media.kind === 'video';
  const cover = media.thumbUrl ?? (isVideo ? null : media.url);
  const duration = videoDurationLabel(media.durationMs);
  const review = post.status === 'under_review';
  const reported = Boolean(
    post.myReport && (post.myReport.status === 'open' || post.myReport.status === 'reviewing')
  );
  const formatCount = (value: number) =>
    value >= 1000
      ? formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 })
      : formatNumber(value);

  const handleCall = () => {
    startCall(post.userId).catch((error) => {
      Alert.alert(t('calls.errorTitle'), callErrorMessage(error));
    });
  };

  const handleMore = () => {
    if (adminEnabled && onAdminPress) {
      onAdminPress(post);
      return;
    }
    if (post.isOwner) {
      onPress(post);
      return;
    }
    const items: { text: string; onPress?: () => void; style?: 'cancel' }[] = [];
    if (giftEnabled) items.push({ text: t('gifts.rail'), onPress: () => onGift(post) });
    if (callEnabled) items.push({ text: t('discover.call'), onPress: handleCall });
    items.push({ text: t('common.cancel'), style: 'cancel' });
    Alert.alert(t('feed.ownerMenu'), undefined, items);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={post.caption ?? `@${post.username}`}
      onPress={() => onPress(post)}
      onLongPress={adminEnabled && onAdminPress ? () => onAdminPress(post) : undefined}
      delayLongPress={350}
      style={({ pressed }) => [{ width }, pressed ? { opacity: 0.92 } : null]}
    >
      <View
        style={{
          width,
          height: Math.round(width * TILE_RATIO),
          borderRadius: PIN_RADIUS,
          overflow: 'hidden',
          backgroundColor: colors.surfaceStrong,
        }}
      >
        {cover ? (
          <Image
            source={{ uri: cover }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={120}
          />
        ) : (
          <View style={styles.placeholder}>
            <Ionicons name="videocam-outline" size={24} color={colors.muted} />
          </View>
        )}

        {isVideo && active ? (
          <PinVideoPreview key={post.id} uri={media.url} seconds={previewSeconds} />
        ) : null}

        <LinearGradient
          colors={SCRIM_COLORS}
          locations={[0.35, 1]}
          style={styles.scrim}
          pointerEvents="none"
        />

        {isVideo && !active ? (
          <View style={styles.playOverlay} pointerEvents="none">
            <View style={styles.playButton}>
              <Ionicons name="play" size={18} color="#FFFFFF" style={{ marginLeft: 2 }} />
            </View>
          </View>
        ) : null}

        <View style={styles.topLeftRow} pointerEvents="none">
          {isVip ? <VipBadge size="xs" /> : null}
          {busy ? (
            <View style={styles.statusBadge}>
              <PulseDot color={colors.warning} />
              <AppText variant="small" style={styles.badgeText} numberOfLines={1}>
                {t('discover.inCall')}
              </AppText>
            </View>
          ) : reported ? (
            <View style={styles.reportBadge}>
              <Ionicons name="flag" size={10} color="#FFFFFF" />
            </View>
          ) : review ? (
            <View style={styles.reviewBadge}>
              <Ionicons name="time-outline" size={10} color="#FFFFFF" />
            </View>
          ) : null}
          {country ? (
            <View
              style={styles.flagBadge}
              accessible
              accessibilityLabel={countryName(country, language)}
            >
              <AppText style={styles.flagText}>{flagEmoji(country.code)}</AppText>
            </View>
          ) : null}
        </View>

        <View style={styles.topRightRow} pointerEvents="none">
          <View style={styles.topRightBadges}>
            {post.media.length > 1 ? (
              <View style={styles.stackBadge}>
                <Ionicons name="copy-outline" size={10} color="#FFFFFF" />
              </View>
            ) : null}
            {isVideo && duration ? (
              <View style={styles.durationBadge}>
                <AppText variant="small" style={styles.badgeText}>
                  {duration}
                </AppText>
              </View>
            ) : null}
          </View>
          {pricePerMinute !== null ? (
            <View style={styles.pricePill}>
              <LinearGradient
                colors={GOLD_PILL}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
              <Ionicons name="logo-bitcoin" size={9} color={GOLD_INK} />
              <AppText style={styles.priceText} numberOfLines={1}>
                {t('discover.priceShort', { price: pricePerMinute })}
              </AppText>
            </View>
          ) : null}
        </View>

        <View style={styles.overlay}>
          <View style={styles.userRow}>
            <View style={[styles.avatarRing, isVip ? styles.avatarRingVip : null]}>
              <Avatar
                uri={post.avatarUrl}
                name={post.username}
                size={isVip ? 30 : 28}
                userId={post.userId}
              />
            </View>
            <AppText variant="caption" numberOfLines={1} style={[styles.nameText, { flexShrink: 1 }]}>
              @{post.username}
            </AppText>
            {identity?.verified ? <VerifiedBadge size={12} gender={identity.gender} /> : null}
            {!post.isOwner && callEnabled ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('discover.call')}
                hitSlop={8}
                onPress={(event) => {
                  event.stopPropagation();
                  handleCall();
                }}
                style={({ pressed }) => [styles.callButton, pressed ? { opacity: 0.8 } : null]}
              >
                <Ionicons name="videocam" size={14} color="#FFFFFF" />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.statsRow}>
            {likeEnabled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={formatCount(post.likeCount)}
              accessibilityState={{ selected: post.likedByMe }}
              hitSlop={8}
              onPress={(event) => {
                event.stopPropagation();
                onLike(post);
              }}
              style={styles.statButton}
            >
              <Ionicons name="heart" size={17} color="#FF3B5C" />
              <AppText variant="small" style={styles.statText}>
                {formatCount(post.likeCount)}
              </AppText>
            </Pressable>
            ) : null}
            {commentEnabled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('feed.comments')}
              hitSlop={8}
              onPress={(event) => {
                event.stopPropagation();
                onComment(post);
              }}
              style={styles.statButton}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={16} color="#FFFFFF" />
              <AppText variant="small" style={styles.statText}>
                {formatCount(post.commentCount)}
              </AppText>
            </Pressable>
            ) : null}
            <View style={{ flex: 1 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={adminEnabled ? 'Yönetici işlemleri' : t('feed.ownerMenu')}
              hitSlop={8}
              onPress={(event) => {
                event.stopPropagation();
                handleMore();
              }}
              style={styles.moreButton}
            >
              <Ionicons
                name={adminEnabled ? 'shield-half-outline' : 'ellipsis-horizontal'}
                size={adminEnabled ? 17 : 18}
                color="#FFFFFF"
              />
            </Pressable>
          </View>
        </View>
      </View>
    </Pressable>
  );
});

interface ExploreMasonryProps {
  items: FeedPost[];
  onPressPost: (post: FeedPost) => void;
  /** Izgaradaki hediye düğmesi: gönderiyi hediye sayfası açık olarak açar. */
  onGiftPost?: (post: FeedPost) => void;
  onLikePost?: (post: FeedPost) => void;
  onCommentPost?: (post: FeedPost) => void;
  /** Yönetici yetkisi olan hesaplarda pencereden doğrudan moderasyon açar. */
  adminEnabled?: boolean;
  onAdminPress?: (post: FeedPost) => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  onEndReached?: () => void;
  previewSeconds?: number;
  busyUserIds?: Set<string>;
  identityBadges?: Map<string, IdentityBadge>;
  empty?: ReactElement | null;
  footer?: ReactElement | null;
  header?: ReactElement | null;
  listRef?: RefObject<FlatList<FeedPost> | null>;
}

export function ExploreMasonry({
  items,
  onPressPost,
  onGiftPost,
  onLikePost,
  onCommentPost,
  adminEnabled,
  onAdminPress,
  refreshing = false,
  onRefresh,
  onEndReached,
  previewSeconds = 3,
  busyUserIds,
  identityBadges,
  empty,
  footer,
  header,
  listRef,
}: ExploreMasonryProps) {
  const { width } = useWindowDimensions();
  const columnWidth = Math.floor((width - H_PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  const tileHeight = Math.round(columnWidth * TILE_RATIO);
  const rowHeight = tileHeight + GAP;
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const scrollingRef = useRef(false);
  const scrollIdleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setAppActive(state === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(
    () => () => {
      if (scrollIdleTimer.current) clearTimeout(scrollIdleTimer.current);
    },
    []
  );

  // Üstteki birkaç videodan üçü sırayla, sessiz önizlenir.
  const previewIds = useMemo(
    () =>
      items
        .slice(0, PREVIEW_CANDIDATES)
        .filter((post) => post.media[0]?.kind === 'video')
        .slice(0, PREVIEW_COUNT)
        .map((post) => post.id),
    [items]
  );

  useFocusEffect(
    useCallback(() => {
      if (!appActive || previewIds.length === 0) {
        setPreviewId(null);
        return;
      }
      let cancelled = false;
      let index = 0;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const step = () => {
        if (cancelled) return;
        // Kaydırma sürerken yeni video önizlemesi başlatma; bitince devam et.
        if (scrollingRef.current) {
          timer = setTimeout(step, 400);
          return;
        }
        if (index >= previewIds.length) {
          setPreviewId(null);
          return;
        }
        setPreviewId(previewIds[index]);
        index += 1;
        timer = setTimeout(step, Math.max(1, previewSeconds) * 1000 + PREVIEW_HOLD_MS);
      };
      step();
      return () => {
        cancelled = true;
        if (timer) clearTimeout(timer);
        setPreviewId(null);
      };
    }, [previewIds, previewSeconds, appActive])
  );

  const handleScroll = useCallback(() => {
    scrollingRef.current = true;
    if (scrollIdleTimer.current) clearTimeout(scrollIdleTimer.current);
    scrollIdleTimer.current = setTimeout(() => {
      scrollingRef.current = false;
    }, 200);
  }, []);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<FeedPost>) => (
      <Pin
        post={item}
        width={columnWidth}
        active={appActive && previewId === item.id}
        busy={busyUserIds?.has(item.userId) ?? false}
        identity={identityBadges?.get(item.userId)}
        previewSeconds={previewSeconds}
        onPress={onPressPost}
        onLike={onLikePost ?? onPressPost}
        onComment={onCommentPost ?? onPressPost}
        onGift={onGiftPost ?? onPressPost}
        adminEnabled={adminEnabled}
        onAdminPress={onAdminPress}
      />
    ),
    [
      columnWidth,
      appActive,
      previewId,
      busyUserIds,
      identityBadges,
      previewSeconds,
      onPressPost,
      onGiftPost,
      onLikePost,
      onCommentPost,
      adminEnabled,
      onAdminPress,
    ]
  );

  const getItemLayout = useCallback(
    (_data: ArrayLike<FeedPost> | null | undefined, index: number) => ({
      length: rowHeight,
      offset: rowHeight * index,
      index,
    }),
    [rowHeight]
  );

  return (
    <FlatList
      ref={listRef}
      data={items}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      numColumns={COLUMNS}
      style={{ flex: 1 }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: 2, paddingBottom: 32 }}
      columnWrapperStyle={{ gap: GAP, paddingHorizontal: H_PADDING }}
      ItemSeparatorComponent={RowSeparator}
      showsVerticalScrollIndicator={false}
      // Başlık eklendiğinde sabit satır ofseti kayar; ölçüm FlatList'e bırakılır.
      getItemLayout={header ? undefined : getItemLayout}
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      updateCellsBatchingPeriod={50}
      windowSize={7}
      removeClippedSubviews={Platform.OS === 'android'}
      onScroll={handleScroll}
      scrollEventThrottle={32}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.6}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        ) : undefined
      }
      ListHeaderComponent={header ?? undefined}
      ListEmptyComponent={empty ?? undefined}
      ListFooterComponent={footer ?? undefined}
    />
  );
}

const styles = themedStyles(() => StyleSheet.create({
  placeholder: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrim: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    height: '52%',
  },
  playOverlay: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.38)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topLeftRow: {
    position: 'absolute',
    top: 8,
    start: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '66%',
  },
  statusBadge: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.58)',
  },
  flagBadge: {
    height: 22,
    minWidth: 26,
    paddingHorizontal: 4,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.58)',
  },
  flagText: {
    fontSize: 13,
    lineHeight: 16,
  },
  topRightRow: {
    position: 'absolute',
    top: 8,
    end: 8,
    alignItems: 'flex-end',
    gap: 4,
  },
  topRightBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pricePill: {
    height: 21,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.7)',
    overflow: 'hidden',
    shadowColor: '#FFB300',
    shadowOpacity: 0.55,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  priceText: {
    fontSize: 10,
    fontWeight: '800',
    color: GOLD_INK,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
  },
  durationBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.68)',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '600',
  },
  stackBadge: {
    padding: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.58)',
  },
  reviewBadge: {
    padding: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(180,120,0,0.85)',
  },
  reportBadge: {
    padding: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(200,32,48,0.9)',
  },
  overlay: {
    position: 'absolute',
    start: 10,
    end: 8,
    bottom: 9,
    gap: 6,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  avatarRing: {
    width: 34,
    height: 34,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRingVip: {
    borderWidth: 2.5,
    borderColor: VIP_COLORS.gold,
    backgroundColor: 'rgba(245,196,81,0.18)',
  },
  nameText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12.5,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '600',
  },
  callButton: {
    marginStart: 'auto',
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreButton: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
