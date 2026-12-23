import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  memo,
  useCallback,
  type ReactElement,
  type RefObject,
} from 'react';
import {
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
import { colors, themedStyles } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { FeedPost } from '../types';
import { videoDurationLabel } from './FeedGrid';

const COLUMNS = 3;
/** Instagram gibi: kareler arası ince birleşim, kenardan kenara tam genişlik. */
const GAP = 2;
const H_PADDING = 0;
const PIN_RADIUS = 8;
/**
 * Üç sütunlu keşfet ızgarasında pencereler eşit kalır; karolar dikdörtgen
 * ve biraz daha büyük olsun diye dikey oran yukarı çekilir.
 */
const TILE_RATIO = 1.4;
const SCRIM_COLORS = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.58)'] as const;

const keyExtractor = (post: FeedPost) => post.id;

const RowSeparator = () => <View style={{ height: GAP }} />;

/**
 * Keşfet penceresi: referans görseldeki gibi yalnızca kapak ve izlenme
 * sayısını gösterir; beğeni/yorum/hediye işlemleri gönderi ekranındadır.
 */
const Pin = memo(function Pin({
  post,
  width,
  onPress,
  adminEnabled,
  onAdminPress,
}: {
  post: FeedPost;
  width: number;
  onPress: (post: FeedPost) => void;
  /** Yönetici yetkili hesaplarda pencereye uzun basış moderasyonu açar. */
  adminEnabled?: boolean;
  onAdminPress?: (post: FeedPost) => void;
}) {
  const { formatNumber } = useI18n();
  const adminOn = useFeature('post.admin');
  const canModerate = Boolean(adminEnabled && adminOn);
  const media = post.media[0];
  if (!media) return null;
  const isVideo = media.kind === 'video';
  const cover = media.thumbUrl ?? (isVideo ? null : media.url);
  const duration = videoDurationLabel(media.durationMs);
  const formatCount = (value: number) =>
    value >= 1000
      ? formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 })
      : formatNumber(value);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={post.caption ?? `@${post.username}`}
      onPress={() => onPress(post)}
      onLongPress={canModerate && onAdminPress ? () => onAdminPress(post) : undefined}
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
            recyclingKey={post.id}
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

        <LinearGradient
          colors={SCRIM_COLORS}
          locations={[0.45, 1]}
          style={styles.scrim}
          pointerEvents="none"
        />

        {isVideo && duration ? (
          <View style={styles.durationBadge}>
            <AppText variant="small" style={styles.badgeText}>
              {duration}
            </AppText>
          </View>
        ) : null}

        <View style={styles.viewRow} pointerEvents="none">
          <Ionicons name="eye-outline" size={13} color="#FFFFFF" />
          <AppText variant="small" style={styles.viewText}>
            {formatCount(post.viewCount)}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
});

interface ExploreMasonryProps {
  items: FeedPost[];
  onPressPost: (post: FeedPost) => void;
  /** Yönetici yetkisi olan hesaplarda pencereden doğrudan moderasyon açar. */
  adminEnabled?: boolean;
  onAdminPress?: (post: FeedPost) => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  onEndReached?: () => void;
  empty?: ReactElement | null;
  footer?: ReactElement | null;
  header?: ReactElement | null;
  listRef?: RefObject<FlatList<FeedPost> | null>;
}

export function ExploreMasonry({
  items,
  onPressPost,
  adminEnabled,
  onAdminPress,
  refreshing = false,
  onRefresh,
  onEndReached,
  empty,
  footer,
  header,
  listRef,
}: ExploreMasonryProps) {
  const { width } = useWindowDimensions();
  const columnWidth = Math.floor((width - H_PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  const tileHeight = Math.round(columnWidth * TILE_RATIO);
  const rowHeight = tileHeight + GAP;

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<FeedPost>) => (
      <Pin
        post={item}
        width={columnWidth}
        onPress={onPressPost}
        adminEnabled={adminEnabled}
        onAdminPress={onAdminPress}
      />
    ),
    [columnWidth, onPressPost, adminEnabled, onAdminPress]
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
      initialNumToRender={9}
      maxToRenderPerBatch={9}
      updateCellsBatchingPeriod={50}
      windowSize={5}
      removeClippedSubviews={Platform.OS === 'android'}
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
    height: '45%',
  },
  durationBadge: {
    position: 'absolute',
    top: 8,
    end: 8,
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
  viewRow: {
    position: 'absolute',
    start: 10,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    lineHeight: 14,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
}));
