import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard } from '@/features/featureControls';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { fetchMyCollection, toPrivatePhotoError } from '@/features/privatePhotos/api';
import {
  getPrivatePhotoMediaHeaders,
  privatePhotoMediaUrl,
} from '@/features/privatePhotos/media';
import type { PrivatePhotoCollectionItem } from '@/features/privatePhotos/types';
import {
  PRIVATE_GOLD_INK,
  PRIVATE_GOLD_PILL,
  PRIVATE_PINK,
  PRIVATE_PINK_BORDER,
  PRIVATE_PINK_SOFT,
} from '@/features/privatePhotos/tokens';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { useTheme } from '@/features/theme/ThemeProvider';
import { formatDate } from '@/features/profile/utils';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

export default function PrivateCollectionScreen() {
  return (
    <FeatureGuard feature="private_photos.collection">
      <PrivateCollectionScreenInner />
    </FeatureGuard>
  );
}

function PrivateCollectionScreenInner() {
  const { t, locale, formatNumber } = useI18n();
  const router = useRouter();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const { width } = useWindowDimensions();
  const gridPadding = spacing.md;
  const gridGap = spacing.sm;
  const cardWidth = Math.floor((width - gridPadding * 2 - gridGap) / 2);
  const cardHeight = Math.round(cardWidth * 1.28);
  const [items, setItems] = useState<PrivatePhotoCollectionItem[]>([]);
  const [mediaHeaders, setMediaHeaders] = useState<Record<string, string> | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);

  // Satın alınan orijinaller koleksiyonda açık görünür; ekran görüntüsü/kayıt engellenir.
  useScreenProtection('private-photo-collection', true, {
    surface: 'private_photo_collection',
  });

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    try {
      const [next, headers] = await Promise.all([
        fetchMyCollection(),
        getPrivatePhotoMediaHeaders(),
      ]);
      setItems(next);
      setMediaHeaders(headers);
      setError(null);
    } catch (caught) {
      setError(
        caught instanceof DataError ? caught.messageKey : toPrivatePhotoError(caught).messageKey
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load])
  );

  const soft = dark ? 'rgba(255,22,133,0.16)' : PRIVATE_PINK_SOFT;
  const softBorder = dark ? 'rgba(255,22,133,0.32)' : PRIVATE_PINK_BORDER;
  const pinkInk = dark ? '#FF6CA8' : PRIVATE_PINK;
  const cardBorder = dark ? colors.border : PRIVATE_PINK_BORDER;

  return (
    <Screen padded={false} edges={['top']}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <BackHeader
          title={t('privatePhotos.collection.title')}
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('privatePhotos.sell.short')}
              onPress={() => router.push('/private-photos/new')}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 12,
                height: 34,
                borderRadius: 999,
                backgroundColor: soft,
                borderWidth: 1,
                borderColor: softBorder,
              }}
            >
              <Ionicons name="add" size={15} color={pinkInk} />
              <AppText style={{ fontSize: 12, fontWeight: '800', color: pinkInk }}>
                {t('privatePhotos.sell.short')}
              </AppText>
            </Pressable>
          }
        />
        <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.md }}>
          {t('privatePhotos.collection.subtitle')}
        </AppText>
        {error ? (
          <View style={{ marginBottom: spacing.md }}>
            <Notice tone="error" message={t(error)} />
          </View>
        ) : null}
      </View>

      {loading && items.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.photoId}
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          contentContainerStyle={{
            paddingHorizontal: gridPadding,
            paddingBottom: spacing.xxl,
            gap: gridGap,
            flexGrow: 1,
          }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
          ListEmptyComponent={
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: 72 }}>
              <View
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  backgroundColor: soft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="albums-outline" size={30} color={pinkInk} />
              </View>
              <AppText variant="heading" style={{ textAlign: 'center' }}>
                {t('privatePhotos.collection.emptyTitle')}
              </AppText>
              <AppText
                variant="caption"
                color={colors.textSecondary}
                style={{ textAlign: 'center', maxWidth: 280 }}
              >
                {t('privatePhotos.collection.emptyBody')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace('/(tabs)')}
                style={({ pressed }) => ({
                  marginTop: spacing.md,
                  height: 42,
                  paddingHorizontal: 20,
                  borderRadius: 999,
                  backgroundColor: PRIVATE_PINK,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: pressed ? 0.88 : 1,
                })}
              >
                <AppText style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 }}>
                  {t('privatePhotos.collection.discover')}
                </AppText>
              </Pressable>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                item.caption?.trim() ? item.caption : t('privatePhotos.card.title')
              }
              onPress={() => router.push(`/private-photos/collection/${item.photoId}`)}
              style={({ pressed }) => ({
                width: cardWidth,
                height: cardHeight,
                borderRadius: radius.lg,
                overflow: 'hidden',
                backgroundColor: colors.surfaceStrong,
                borderWidth: 1,
                borderColor: cardBorder,
                opacity: pressed ? 0.9 : 1,
              })}
            >
              {item.available && mediaHeaders ? (
                <Image
                  source={{
                    uri: privatePhotoMediaUrl(item.photoId),
                    headers: mediaHeaders,
                  }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  transition={150}
                />
              ) : item.previewUrl ? (
                <Image
                  source={{ uri: item.previewUrl }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  blurRadius={18}
                />
              ) : (
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    { backgroundColor: '#2A0F1E', alignItems: 'center', justifyContent: 'center' },
                  ]}
                >
                  <Ionicons name="eye-off-outline" size={28} color="rgba(255,255,255,0.5)" />
                </View>
              )}

              {!item.available ? (
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      backgroundColor: 'rgba(20,6,14,0.58)',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: spacing.xs,
                    },
                  ]}
                >
                  <Ionicons name="eye-off" size={22} color="#FFFFFF" />
                  <AppText style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>
                    {t('privatePhotos.detail.unavailable')}
                  </AppText>
                </View>
              ) : null}

              <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.82)']}
                locations={[0.42, 1]}
                style={styles.scrim}
                pointerEvents="none"
              />

              {item.available ? (
                <View style={styles.pricePill}>
                  <LinearGradient
                    colors={PRIVATE_GOLD_PILL}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                  />
                  <Ionicons name="logo-bitcoin" size={10} color={PRIVATE_GOLD_INK} />
                  <AppText style={{ fontSize: 11, fontWeight: '800', color: PRIVATE_GOLD_INK }}>
                    {formatNumber(item.pricePaid)}
                  </AppText>
                </View>
              ) : null}

              <View style={styles.bottomInfo} pointerEvents="none">
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <Avatar
                    uri={item.seller.avatarUrl}
                    name={item.seller.username}
                    size={22}
                    userId={item.seller.id}
                  />
                  <AppText
                    style={styles.sellerText}
                    numberOfLines={1}
                  >
                    {t('privatePhotos.collection.purchasedFrom', {
                      username: item.seller.username,
                    })}
                  </AppText>
                  {item.seller.verified ? (
                    <VerifiedBadge
                      size={12}
                      gender={item.seller.gender ?? item.seller.identityGender}
                    />
                  ) : null}
                </View>
                {item.caption?.trim() ? (
                  <AppText style={styles.caption} numberOfLines={2}>
                    {item.caption}
                  </AppText>
                ) : null}
                <AppText style={styles.dateText}>
                  {t('privatePhotos.collection.purchasedOn', {
                    date: formatDate(item.purchasedAt, locale),
                  })}
                </AppText>
              </View>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrim: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    height: '58%',
  },
  gridRow: {
    gap: spacing.sm,
  },
  pricePill: {
    position: 'absolute',
    top: 8,
    end: 8,
    height: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  bottomInfo: {
    position: 'absolute',
    start: spacing.sm,
    end: spacing.sm,
    bottom: spacing.sm,
    gap: 4,
  },
  sellerText: {
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  caption: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 11,
  },
  dateText: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 10,
    fontWeight: '500',
  },
});
