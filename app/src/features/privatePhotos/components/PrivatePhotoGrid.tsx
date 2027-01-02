import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
  type ListRenderItemInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import type { ReactElement, RefObject } from 'react';
import { useState } from 'react';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import type { PrivatePhoto } from '../types';
import { PrivatePhotoCard } from './PrivatePhotoCard';

const COLUMNS = 2;
const GAP = 10;
const H_PADDING = 12;
const MAX_WIDTH = 620;

interface PrivatePhotoGridProps {
  items: PrivatePhoto[];
  loading: boolean;
  error: TranslationKey | null;
  refreshing: boolean;
  loadingMore: boolean;
  moreError: TranslationKey | null;
  onRefresh: () => void;
  onRetry: () => void;
  onEndReached: () => void;
  onPressPhoto: (photo: PrivatePhoto) => void;
  onMorePhoto?: (photo: PrivatePhoto) => void;
  /** feed.moderate yetkili yöneticiye kart üzerindeki akış görünürlük düğmesini verir. */
  onModeratePhoto?: (photo: PrivatePhoto) => void;
  header?: ReactElement | null;
  emptyTitle: string;
  emptyBody: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  emptyIcon?: keyof typeof Ionicons.glyphMap;
  /** Yüzen alt sekme kapsülünün son karoların üstüne binmemesi için alt boşluk. */
  bottomPadding?: number;
  listRef?: RefObject<FlatList<PrivatePhoto> | null>;
  /** Kaydırma olayı üst bileşene aktarılır (üst bölümün kayarak kapanması için). */
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

export function PrivatePhotoGrid({
  items,
  loading,
  error,
  refreshing,
  loadingMore,
  moreError,
  onRefresh,
  onRetry,
  onEndReached,
  onPressPhoto,
  onMorePhoto,
  onModeratePhoto,
  header = null,
  emptyTitle,
  emptyBody,
  emptyActionLabel,
  onEmptyAction,
  emptyIcon = 'lock-closed-outline',
  bottomPadding = spacing.xl,
  listRef,
  onScroll,
}: PrivatePhotoGridProps) {
  const { t } = useI18n();
  const [width, setWidth] = useState(0);

  const containerWidth = width > 0 ? Math.min(width, MAX_WIDTH) : 0;
  const tileWidth = containerWidth > 0 ? (containerWidth - H_PADDING * 2 - GAP) / COLUMNS : 0;

  if (loading && items.length === 0) {
    return (
      <View style={styles.root} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {header}
        <View style={styles.skeletonRow}>
          {[0, 1].map((column) => (
            <View key={column} style={styles.skeletonColumn}>
              {[0, 1, 2].map((slot) => (
                <View key={slot} style={[styles.skeletonTile, { backgroundColor: colors.surface }]} />
              ))}
            </View>
          ))}
        </View>
      </View>
    );
  }

  if (error && items.length === 0) {
    return (
      <View
        style={styles.root}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {header}
        <View style={styles.stateBox}>
          <Ionicons name="cloud-offline-outline" size={34} color={colors.muted} />
          <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
            {t(error)}
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={onRetry}
            style={({ pressed }) => [
              styles.retryButton,
              { backgroundColor: colors.surface },
              pressed ? { opacity: 0.8 } : null,
            ]}
          >
            <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
              {t('common.retry')}
            </AppText>
          </Pressable>
        </View>
      </View>
    );
  }

  const renderItem = ({ item }: ListRenderItemInfo<PrivatePhoto>) => (
    <PrivatePhotoCard
      photo={item}
      width={tileWidth > 0 ? tileWidth : 160}
      onPress={onPressPhoto}
      onMore={onMorePhoto}
      onModerate={onModeratePhoto}
    />
  );

  return (
    <View style={styles.root} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <Animated.FlatList
        ref={listRef as unknown as RefObject<FlatList<PrivatePhoto> | null>}
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        numColumns={COLUMNS}
        columnWrapperStyle={styles.column}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        updateCellsBatchingPeriod={40}
        ListHeaderComponent={header ?? undefined}
        contentContainerStyle={[styles.content, { paddingBottom: bottomPadding }]}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={onScroll ? 16 : undefined}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        onEndReached={onEndReached}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          <View style={[styles.stateBox, { paddingTop: 64 }]}>
            <View style={[styles.emptyIconCircle, { backgroundColor: colors.surface }]}>
              <Ionicons name={emptyIcon} size={30} color={colors.muted} />
            </View>
            <AppText variant="heading" style={{ textAlign: 'center' }}>
              {emptyTitle}
            </AppText>
            <AppText
              variant="caption"
              color={colors.textSecondary}
              style={{ textAlign: 'center', maxWidth: 280 }}
            >
              {emptyBody}
            </AppText>
            {emptyActionLabel && onEmptyAction ? (
              <Pressable
                accessibilityRole="button"
                onPress={onEmptyAction}
                style={({ pressed }) => [styles.ctaButton, pressed ? { opacity: 0.88 } : null]}
              >
                <Ionicons name="add-circle-outline" size={16} color="#FFFFFF" />
                <AppText color="#FFFFFF" style={{ fontWeight: '800', fontSize: 13.5 }}>
                  {emptyActionLabel}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : moreError ? (
            <Pressable
              accessibilityRole="button"
              onPress={onEndReached}
              style={{ paddingVertical: spacing.lg, alignItems: 'center', gap: 4 }}
            >
              <AppText variant="caption" color={colors.danger}>
                {t(moreError)}
              </AppText>
              <AppText variant="small" color={colors.accent}>
                {t('common.retry')}
              </AppText>
            </Pressable>
          ) : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: H_PADDING, flexGrow: 1 },
  column: { gap: GAP, marginBottom: GAP },
  skeletonRow: {
    flexDirection: 'row',
    gap: GAP,
    paddingHorizontal: H_PADDING,
    paddingTop: spacing.xs,
  },
  skeletonColumn: { flex: 1, gap: GAP },
  skeletonTile: { aspectRatio: 1 / 1.25, borderRadius: 16, backgroundColor: '#F6F7F9' },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#F6F7F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButton: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#F6F7F9',
  },
  ctaButton: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    height: 42,
    borderRadius: 999,
    backgroundColor: '#FF1685',
  },
});
