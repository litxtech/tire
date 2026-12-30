import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from 'react';
import {
  AppState,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type ListRenderItem,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { UserName } from '@/features/nameBadges/components/UserName';
import { useI18n } from '@/i18n';
import { useVipFlags } from '@/features/vip/flagsCache';
import { VIP_COLORS } from '@/features/vip/vipTheme';
import type { FeedPost } from '../types';
import { videoDurationLabel } from './FeedGrid';

const MAX_FEED_WIDTH = 620;
// Yalnızca %70 görünen videolar önizlenir; kaydırma sırasında tek oynatıcı kalır.
const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 70, minimumViewTime: 250 };
const MIN_RATIO = 0.78;
const MAX_RATIO = 1.6;

function aspectRatio(post: FeedPost): number {
  const media = post.media[0];
  if (!media?.width || !media.height) return 1.15;
  const ratio = media.height / media.width;
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio));
}

function PreviewVideo({ uri, seconds }: { uri: string; seconds: number }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = true;
    instance.loop = false;
    // Fatura kontrolü: sadece birkaç saniyelik tampon, tüm videoyu indirme.
    instance.bufferOptions = { preferredForwardBufferDuration: 3, minBufferForPlayback: 1 };
  });

  useEffect(() => {
    try {
      player.play();
    } catch {
      // oynatıcı hazır değilse sessizce geç
    }
    const timer = setTimeout(() => {
      try {
        player.pause();
      } catch {
        // zaten kapalı
      }
    }, Math.max(1, seconds) * 1000);
    return () => {
      clearTimeout(timer);
      try {
        player.pause();
      } catch {
        // unmount sırasında oynatıcı serbest bırakılmış olabilir
      }
    };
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

function ExploreWindow({
  post,
  width,
  active,
  previewSeconds,
  onPress,
}: {
  post: FeedPost;
  width: number;
  active: boolean;
  previewSeconds: number;
  onPress: (post: FeedPost) => void;
}) {
  const { t } = useI18n();
  const vipFlags = useVipFlags(post.userId);
  const isVip = vipFlags.showBadge;
  const media = post.media[0];
  if (!media) return null;
  const isVideo = media.kind === 'video';
  const cover = media.thumbUrl ?? (isVideo ? null : media.url);
  const duration = videoDurationLabel(media.durationMs);
  const height = Math.round(width * aspectRatio(post));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={post.caption ?? t('feed.video')}
      onPress={() => onPress(post)}
      style={{ width, height, marginBottom: spacing.sm, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.surfaceStrong }}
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
          <Ionicons name="videocam-outline" size={30} color={colors.muted} />
        </View>
      )}

      {isVideo && active ? <PreviewVideo uri={media.url} seconds={previewSeconds} /> : null}

      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.78)']}
        locations={[0.45, 1]}
        style={styles.scrim}
        pointerEvents="none"
      />

      <View style={styles.topRow} pointerEvents="none">
        {post.media.length > 1 ? (
          <View style={styles.pill}>
            <Ionicons name="copy-outline" size={11} color="#FFFFFF" />
          </View>
        ) : null}
        {isVideo ? (
          <View style={styles.pill}>
            <Ionicons name="play" size={10} color="#FFFFFF" />
            {duration ? (
              <AppText variant="small" style={styles.pillText}>
                {duration}
              </AppText>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.bottomInfo} pointerEvents="none">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <View style={[styles.avatarRing, isVip ? styles.avatarRingVip : null]}>
            <Avatar
              uri={post.avatarUrl}
              name={post.username}
              size={isVip ? 30 : 28}
              userId={post.userId}
            />
          </View>
          <UserName
            name={`@${post.username}`}
            userId={post.userId}
            surface="feed"
            badgeSize="xs"
            variant="caption"
            numberOfLines={1}
            gap={4}
            style={styles.userText}
            rowStyle={{ flexShrink: 1, minWidth: 0 }}
            trailing={isVip ? <VipBadge size="xs" /> : null}
          />
        </View>
        {post.caption ? (
          <AppText variant="small" style={styles.caption} numberOfLines={2}>
            {post.caption}
          </AppText>
        ) : null}
      </View>

      {post.myReport && (post.myReport.status === 'open' || post.myReport.status === 'reviewing') ? (
        <View style={styles.reportBadge} pointerEvents="none">
          <Ionicons name="flag" size={10} color="#FFFFFF" />
          <AppText variant="small" style={styles.pillText}>
            {t('feed.reportStatus.badge')}
          </AppText>
        </View>
      ) : post.status === 'under_review' ? (
        <View style={styles.reviewBadge} pointerEvents="none">
          <Ionicons name="time-outline" size={10} color="#FFFFFF" />
          <AppText variant="small" style={styles.pillText}>
            {t('feed.underReview')}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

interface ExploreFeedProps {
  items: FeedPost[];
  onPressPost: (post: FeedPost) => void;
  previewSeconds?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
  onEndReached?: () => void;
  empty?: ReactElement | null;
  footer?: ReactElement | null;
}

export function ExploreFeed({
  items,
  onPressPost,
  previewSeconds = 6,
  refreshing = false,
  onRefresh,
  onEndReached,
  empty,
  footer,
}: ExploreFeedProps) {
  const { width } = useWindowDimensions();
  const feedWidth = Math.min(width - spacing.sm * 2, MAX_FEED_WIDTH);
  const [focused, setFocused] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        setActiveId(null);
        activeRef.current = null;
      };
    }, [])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setAppActive(state === 'active');
      if (state !== 'active') {
        setActiveId(null);
        activeRef.current = null;
      }
    });
    return () => sub.remove();
  }, []);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { item: unknown }[] }) => {
      if (Platform.OS === 'web') return;
      const firstVideo = viewableItems.find((token) => {
        const post = token.item as FeedPost;
        return post.media[0]?.kind === 'video';
      });
      const next = firstVideo ? (firstVideo.item as FeedPost).id : null;
      if (next !== activeRef.current) {
        activeRef.current = next;
        setActiveId(next);
      }
    },
    []
  );

  const renderItem: ListRenderItem<FeedPost> = ({ item }) => (
    <ExploreWindow
      post={item}
      width={feedWidth}
      active={focused && appActive && Platform.OS !== 'web' && activeId === item.id}
      previewSeconds={previewSeconds}
      onPress={onPressPost}
    />
  );

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      contentContainerStyle={{
        alignItems: 'center',
        paddingHorizontal: spacing.sm,
        paddingTop: spacing.xs,
        paddingBottom: spacing.xxl,
      }}
      style={{ flex: 1 }}
      showsVerticalScrollIndicator={false}
      onViewableItemsChanged={onViewableItemsChanged}
      viewabilityConfig={VIEWABILITY_CONFIG}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.6}
      refreshing={refreshing}
      onRefresh={onRefresh}
      ListEmptyComponent={empty ?? undefined}
      ListFooterComponent={footer ?? undefined}
      removeClippedSubviews
      initialNumToRender={3}
      maxToRenderPerBatch={3}
      windowSize={5}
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
    backgroundColor: colors.surfaceStrong,
  },
  scrim: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    height: '58%',
  },
  topRow: {
    position: 'absolute',
    top: 10,
    start: 10,
    end: 10,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 6,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  pillText: {
    color: '#FFFFFF',
    fontSize: 10,
  },
  bottomInfo: {
    position: 'absolute',
    start: spacing.md,
    end: spacing.md,
    bottom: spacing.md,
    gap: 5,
  },
  avatarRing: {
    width: 34,
    height: 34,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRingVip: {
    borderWidth: 2.5,
    borderColor: VIP_COLORS.gold,
    backgroundColor: 'rgba(245,196,81,0.18)',
  },
  userText: {
    color: '#FFFFFF',
    fontWeight: '600',
    flexShrink: 1,
  },
  caption: {
    color: 'rgba(255,255,255,0.92)',
  },
  reviewBadge: {
    position: 'absolute',
    top: 10,
    start: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(180,120,0,0.85)',
  },
  reportBadge: {
    position: 'absolute',
    top: 10,
    start: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(200,32,48,0.9)',
  },
}));
