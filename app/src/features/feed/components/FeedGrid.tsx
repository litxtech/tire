import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { FeedPost } from '../types';

const GAP = spacing.sm;

export function videoDurationLabel(ms: number | null): string | null {
  if (!ms || ms <= 0) return null;
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

interface PostTileProps {
  post: FeedPost;
  size: number;
  onPress: (post: FeedPost) => void;
  onLongPress?: (post: FeedPost) => void;
  showStatus?: boolean;
}

/**
 * Izgara kartı yalnızca küçük resmi gösterir. Videolar ızgarada kendiliğinden
 * oynatılmaz; tam boy video indirmesi kullanıcı gönderiye dokununca başlar.
 */
export function PostTile({ post, size, onPress, onLongPress, showStatus = true }: PostTileProps) {
  const { t } = useI18n();
  const media = post.media[0];
  if (!media) return null;
  const isVideo = media.kind === 'video';
  const cover = media.thumbUrl ?? (isVideo ? null : media.url);
  const duration = videoDurationLabel(media.durationMs);
  const reported = Boolean(
    post.myReport && (post.myReport.status === 'open' || post.myReport.status === 'reviewing')
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={post.caption ?? t('feed.video')}
      onPress={() => onPress(post)}
      onLongPress={onLongPress ? () => onLongPress(post) : undefined}
      delayLongPress={350}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: radius.md,
        backgroundColor: colors.surfaceStrong,
        overflow: 'hidden',
        opacity: pressed ? 0.86 : 1,
      })}
    >
      {cover ? (
        <Image
          source={{ uri: cover }}
          recyclingKey={post.id}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
        />
      ) : (
        <View style={styles.videoPlaceholder}>
          <Ionicons name="videocam-outline" size={22} color={colors.muted} />
        </View>
      )}

      {isVideo ? (
        <View style={styles.videoBadge}>
          <Ionicons name="play" size={10} color="#FFFFFF" />
          {duration ? (
            <AppText variant="small" style={{ color: '#FFFFFF', fontSize: 10 }}>
              {duration}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {post.media.length > 1 ? (
        <View style={styles.stackBadge}>
          <Ionicons name="copy-outline" size={11} color="#FFFFFF" />
        </View>
      ) : null}

      {showStatus && reported ? (
        <View style={styles.reportBadge}>
          <Ionicons name="flag" size={10} color="#FFFFFF" />
        </View>
      ) : showStatus && post.status === 'under_review' ? (
        <View style={styles.reviewBadge}>
          <Ionicons name="time-outline" size={10} color="#FFFFFF" />
          <AppText variant="small" style={{ color: '#FFFFFF', fontSize: 9 }}>
            {t('feed.underReview')}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

interface ProfilePostGridProps {
  items: FeedPost[];
  onPressPost: (post: FeedPost) => void;
  onLongPressPost?: (post: FeedPost) => void;
  horizontalPadding?: number;
}

export function ProfilePostGrid({
  items,
  onPressPost,
  onLongPressPost,
  horizontalPadding = spacing.xl,
}: ProfilePostGridProps) {
  const { width } = useWindowDimensions();
  const size = Math.floor((width - horizontalPadding * 2 - GAP * 2) / 3);

  const rows = useMemo(() => {
    const result: FeedPost[][] = [];
    for (let i = 0; i < items.length; i += 3) result.push(items.slice(i, i + 3));
    return result;
  }, [items]);

  return (
    <View style={{ paddingHorizontal: horizontalPadding, gap: GAP }}>
      {rows.map((row) => (
        <View key={row[0].id} style={{ flexDirection: 'row', gap: GAP }}>
          {row.map((post) => (
            <PostTile
              key={post.id}
              post={post}
              size={size}
              onPress={onPressPost}
              onLongPress={onLongPressPost}
              showStatus={false}
            />
          ))}
          {row.length < 3 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  videoPlaceholder: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoBadge: {
    position: 'absolute',
    top: 6,
    end: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  stackBadge: {
    position: 'absolute',
    top: 6,
    start: 6,
    padding: 4,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  reviewBadge: {
    position: 'absolute',
    bottom: 6,
    start: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(180,120,0,0.85)',
  },
  reportBadge: {
    position: 'absolute',
    bottom: 6,
    start: 6,
    padding: 3,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(200,32,48,0.9)',
  },
});
