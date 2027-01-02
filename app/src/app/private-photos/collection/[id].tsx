import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import {
  fetchPrivatePhoto,
  toPrivatePhotoError,
} from '@/features/privatePhotos/api';
import {
  clearPrivatePhotoCache,
  loadPrivatePhotoLocalUri,
} from '@/features/privatePhotos/media';
import {
  PRIVATE_INK,
  PRIVATE_INK_SOFT,
  PRIVATE_PINK,
  PRIVATE_PINK_BORDER,
  PRIVATE_PINK_SOFT,
} from '@/features/privatePhotos/tokens';
import type { PrivatePhoto } from '@/features/privatePhotos/types';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { useTheme } from '@/features/theme/ThemeProvider';
import { formatDate } from '@/features/profile/utils';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

export default function PrivatePhotoViewerScreen() {
  return (
    <FeatureGuard feature="profile.private_photos" fallback="/profile">
    <FeatureGuard feature="private_photos.viewer" fallback="/profile">
      <PrivatePhotoViewerScreenInner />
    </FeatureGuard>
    </FeatureGuard>
  );
}

function PrivatePhotoViewerScreenInner() {
  const { t, locale, formatNumber } = useI18n();
  const router = useRouter();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const soft = dark ? 'rgba(255,22,133,0.16)' : PRIVATE_PINK_SOFT;
  const softBorder = dark ? 'rgba(255,22,133,0.32)' : PRIVATE_PINK_BORDER;
  const pinkInk = dark ? '#FF6CA8' : PRIVATE_PINK;
  const ink = dark ? colors.text : PRIVATE_INK;
  const inkSoft = dark ? colors.textSecondary : PRIVATE_INK_SOFT;
  const { id } = useLocalSearchParams<{ id: string }>();
  const photoId = typeof id === 'string' ? id : '';

  const [photo, setPhoto] = useState<PrivatePhoto | null>(null);

  // Satın alınan orijinal fotoğraf yalnızca uygulama içinde görüntülenir;
  // ekran görüntüsü/kayıt ve dosya paylaşımı engellenir.
  useScreenProtection(`private-photo:${photoId || 'unknown'}`, Boolean(photoId), {
    surface: 'private_photo_viewer',
    entityType: 'private_photo',
    entityId: photoId || null,
    targetUserId: photo?.sellerId ?? photo?.seller.id ?? null,
    targetUsername: photo?.seller.username ?? null,
  });
  const [loading, setLoading] = useState(true);
  const [imageLoading, setImageLoading] = useState(true);
  const [localUri, setLocalUri] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const objectUrlRef = useRef<string | null>(null);
  const loadSeqRef = useRef(0);

  const purgeLocal = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (photoId) void clearPrivatePhotoCache(photoId);
  }, [photoId]);

  useEffect(() => () => purgeLocal(), [purgeLocal]);

  const load = useCallback(async () => {
    if (!photoId) {
      setError('privatePhotos.errors.notFound');
      setLoading(false);
      return;
    }
    const seq = loadSeqRef.current + 1;
    loadSeqRef.current = seq;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    void clearPrivatePhotoCache(photoId);
    setLoading(true);
    setError(null);
    setLocalUri(null);
    setImageLoading(true);
    try {
      const next = await fetchPrivatePhoto(photoId);
      if (seq !== loadSeqRef.current) return;
      setPhoto(next);
      if (next.status !== 'sold') {
        setError('privatePhotos.errors.notAvailable');
        void clearPrivatePhotoCache(photoId);
        return;
      }
      try {
        const uri = await loadPrivatePhotoLocalUri(photoId);
        if (seq !== loadSeqRef.current) {
          if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
          void clearPrivatePhotoCache(photoId);
          return;
        }
        if (uri.startsWith('blob:')) objectUrlRef.current = uri;
        setLocalUri(uri);
      } catch (caught) {
        if (seq !== loadSeqRef.current) return;
        setError(
          caught instanceof DataError
            ? caught.messageKey
            : toPrivatePhotoError(caught, 'privatePhotos.errors.notAvailable').messageKey
        );
      }
    } catch (caught) {
      if (seq !== loadSeqRef.current) return;
      setPhoto(null);
      setError(
        caught instanceof DataError ? caught.messageKey : toPrivatePhotoError(caught).messageKey
      );
      void clearPrivatePhotoCache(photoId);
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [photoId]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        loadSeqRef.current += 1;
        setFullscreen(false);
        purgeLocal();
      };
    }, [load, purgeLocal])
  );

  const available = Boolean(photo && photo.status === 'sold' && localUri);

  return (
    <View style={{ flex: 1 }}>
      <Screen scroll padded={false} edges={['top', 'bottom']}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <BackHeader
          title={t('privatePhotos.viewer.title')}
          fallbackHref="/private-photos/collection"
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('privatePhotos.report.title')}
              hitSlop={8}
              onPress={() =>
                router.push({ pathname: '/private-photos/[id]', params: { id: photoId, report: '1' } })
              }
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="flag-outline" size={17} color={colors.textSecondary} />
            </Pressable>
          }
        />
      </View>

      <View style={{ paddingHorizontal: spacing.xl, gap: spacing.md, paddingBottom: spacing.xl }}>
        {error && !loading ? (
          <View style={{ gap: spacing.md }}>
            <Notice tone="error" message={t(error)} />
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/private-photos/collection')}
              style={({ pressed }) => ({
                height: 46,
                borderRadius: 999,
                backgroundColor: soft,
                borderWidth: 1,
                borderColor: softBorder,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <AppText style={{ color: pinkInk, fontWeight: '800' }}>
                {t('privatePhotos.collection.title')}
              </AppText>
            </Pressable>
          </View>
        ) : null}

        {loading ? (
          <View
            style={{
              height: 420,
              borderRadius: radius.xl,
              backgroundColor: '#1B0A14',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ActivityIndicator color="#FFFFFF" />
          </View>
        ) : available && localUri ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('privatePhotos.viewer.zoomHint')}
              onPress={() => setFullscreen(true)}
              style={{
                borderRadius: radius.xl,
                overflow: 'hidden',
                backgroundColor: '#12060E',
                borderWidth: 1,
                borderColor: dark ? colors.borderStrong : PRIVATE_PINK_BORDER,
              }}
            >
              <Image
                source={{ uri: localUri }}
                style={{ width: '100%', aspectRatio: 4 / 5 }}
                contentFit="contain"
                transition={150}
                onLoadStart={() => setImageLoading(true)}
                onLoadEnd={() => setImageLoading(false)}
              />
              {imageLoading ? (
                <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
                  <ActivityIndicator color="#FFFFFF" />
                </View>
              ) : null}
              <View
                style={{
                  position: 'absolute',
                  bottom: 10,
                  right: 10,
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: 'rgba(0,0,0,0.5)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="expand-outline" size={16} color="#FFFFFF" />
              </View>
            </Pressable>

            {photo ? (
              <View
                style={{
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: dark ? colors.border : PRIVATE_PINK_BORDER,
                  backgroundColor: dark ? colors.surface : '#FFF7FB',
                  padding: spacing.md,
                  gap: spacing.sm,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Avatar
                    uri={photo.seller.avatarUrl}
                    name={photo.seller.username}
                    size={38}
                    userId={photo.seller.id}
                  />
                  <View style={{ flex: 1, gap: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <AppText style={{ fontSize: 14.5, fontWeight: '800', color: ink }}>
                        @{photo.seller.username}
                      </AppText>
                      {photo.seller.verified ? (
                        <VerifiedBadge
                          size={13}
                          gender={photo.seller.gender ?? photo.seller.identityGender}
                        />
                      ) : null}
                    </View>
                    <AppText style={{ fontSize: 11.5, color: inkSoft }}>
                      {photo.purchasedAt
                        ? t('privatePhotos.collection.purchasedOn', {
                            date: formatDate(photo.purchasedAt, locale),
                          })
                        : t('privatePhotos.viewer.title')}
                    </AppText>
                  </View>
                  {photo.purchasedAt ? (
                    <View
                      style={{
                        height: 26,
                        paddingHorizontal: 10,
                        borderRadius: 999,
                        backgroundColor: soft,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <AppText style={{ fontSize: 12, fontWeight: '800', color: pinkInk }}>
                        {t('privatePhotos.coins', { count: formatNumber(photo.pricePaid ?? photo.priceCoins) })}
                      </AppText>
                    </View>
                  ) : null}
                </View>
                {photo.caption?.trim() ? (
                  <AppText style={{ fontSize: 13, color: inkSoft, lineHeight: 18 }}>
                    {photo.caption}
                  </AppText>
                ) : null}
              </View>
            ) : null}

            <AppText
              variant="small"
              color={colors.muted}
              style={{ textAlign: 'center', paddingHorizontal: spacing.md }}
            >
              {t('privatePhotos.viewer.rightsNote')}
            </AppText>
          </>
        ) : null}
      </View>

      </Screen>

      <FullscreenImageModal
        inline
        visible={fullscreen}
        uri={localUri}
        onClose={() => setFullscreen(false)}
      />
    </View>
  );
}
