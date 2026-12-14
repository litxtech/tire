import { Ionicons } from '@expo/vector-icons';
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
import { PulseDot } from '@/components/ui/PulseDot';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, themedStyles } from '@/constants/theme';
import { callErrorMessage } from '@/features/calls/api';
import { useCall } from '@/features/calls/CallContext';
import type { IdentityBadge } from '@/features/profile/identityBadges';
import { useI18n } from '@/i18n';
import type { FeedPost } from '../types';
import { videoDurationLabel } from './FeedGrid';

const COLUMNS = 3;
const GAP = 6;
const H_PADDING = 8;
const PIN_RADIUS = 12;
/** Üçlü ızgarada pencereler eşit; dikey videoyu andıran oran. */
const TILE_RATIO = 1.35;
const PREVIEW_COUNT = 3;
const PREVIEW_CANDIDATES = 12;
const PREVIEW_HOLD_MS = 500;
const SCRIM_COLORS = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.78)'] as const;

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
  onGift,
}: {
  post: FeedPost;
  width: number;
  active: boolean;
  busy: boolean;
  identity?: IdentityBadge;
  previewSeconds: number;
  onPress: (post: FeedPost) => void;
  onGift: (post: FeedPost) => void;
}) {
  const { t } = useI18n();
  const { startCall } = useCall();
  const media = post.media[0];
  if (!media) return null;
  const isVideo = media.kind === 'video';
  const cover = media.thumbUrl ?? (isVideo ? null : media.url);
  const duration = videoDurationLabel(media.durationMs);
  const review = post.status === 'under_review';
  const reported = Boolean(
    post.myReport && (post.myReport.status === 'open' || post.myReport.status === 'reviewing')
  );

  const handleCall = () => {
    startCall(post.userId).catch((error) => {
      Alert.alert(t('calls.errorTitle'), t(callErrorMessage(error)));
    });
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={post.caption ?? t('feed.video')}
      onPress={() => onPress(post)}
      style={{ width }}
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
            <Ionicons name="videocam-outline" size={22} color={colors.muted} />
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

        {busy ? (
          <View style={styles.durationBadge}>
            <PulseDot color={colors.warning} />
            <AppText variant="small" style={styles.badgeText}>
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
        ) : isVideo && duration ? (
          <View style={styles.durationBadge}>
            <AppText variant="small" style={styles.badgeText}>
              {duration}
            </AppText>
          </View>
        ) : null}

        {post.media.length > 1 ? (
          <View style={styles.stackBadge}>
            <Ionicons name="copy-outline" size={9} color="#FFFFFF" />
          </View>
        ) : null}

        <View style={styles.overlay}>
          <View style={{ flex: 1, paddingEnd: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <AppText variant="body" numberOfLines={1} style={[styles.nameText, { flexShrink: 1 }]}>
                @{post.username}
              </AppText>
              {identity?.verified ? (
                <VerifiedBadge size={12} gender={identity.gender} />
              ) : null}
            </View>
            {post.caption ? (
              <AppText variant="small" numberOfLines={1} style={styles.captionText}>
                {post.caption}
              </AppText>
            ) : null}
          </View>
          {!post.isOwner ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('gifts.rail')}
              hitSlop={6}
              onPress={(event) => {
                event.stopPropagation();
                onGift(post);
              }}
              style={({ pressed }) => [styles.giftButton, pressed ? { opacity: 0.8 } : null]}
            >
              <Ionicons name="gift" size={14} color="#FFFFFF" />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('discover.call')}
            hitSlop={6}
            onPress={(event) => {
              event.stopPropagation();
              handleCall();
            }}
            style={({ pressed }) => [styles.callButton, pressed ? { opacity: 0.8 } : null]}
          >
            <Ionicons name="videocam" size={15} color={colors.onPrimary} />
          </Pressable>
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
  refreshing?: boolean;
  onRefresh?: () => void;
  onEndReached?: () => void;
  previewSeconds?: number;
  busyUserIds?: Set<string>;
  identityBadges?: Map<string, IdentityBadge>;
  empty?: ReactElement | null;
  footer?: ReactElement | null;
  header?: ReactElement | null;
}

export function ExploreMasonry({
  items,
  onPressPost,
  onGiftPost,
  refreshing = false,
  onRefresh,
  onEndReached,
  previewSeconds = 3,
  busyUserIds,
  identityBadges,
  empty,
  footer,
  header,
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
        onGift={onGiftPost ?? onPressPost}
      />
    ),
    [columnWidth, appActive, previewId, busyUserIds, identityBadges, previewSeconds, onPressPost, onGiftPost]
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
      initialNumToRender={9}
      maxToRenderPerBatch={9}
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
    height: '48%',
  },
  durationBadge: {
    position: 'absolute',
    top: 6,
    start: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
  },
  stackBadge: {
    position: 'absolute',
    top: 6,
    end: 6,
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  reviewBadge: {
    position: 'absolute',
    top: 6,
    start: 6,
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(180,120,0,0.85)',
  },
  reportBadge: {
    position: 'absolute',
    top: 6,
    start: 6,
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(200,32,48,0.9)',
  },
  overlay: {
    position: 'absolute',
    start: 6,
    end: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 5,
  },
  nameText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 12,
  },
  captionText: {
    color: 'rgba(255,255,255,0.78)',
    marginTop: 1,
    fontSize: 10,
  },
  callButton: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftButton: {
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: 'rgba(255,61,200,0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
}));
