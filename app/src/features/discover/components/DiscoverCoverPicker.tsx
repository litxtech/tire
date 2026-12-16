import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { notifyDiscoverCoverChanged } from '@/features/discover/cache';
import type { DiscoverUser } from '@/features/discover/types';
import { setDiscoverCover, toFeedError } from '@/features/feed/api';
import { useI18n } from '@/i18n';
import type { TranslationKey } from '@/i18n';
import { DISCOVER_CARD_ASPECT, DiscoverCard } from './DiscoverCard';

export interface DiscoverCoverPhoto {
  id: string;
  url: string;
}

export interface DiscoverCoverOwner {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  identityVerified: boolean;
  identityGender: 'male' | 'female' | null;
  pricePerMinute: number;
  isVip: boolean;
  isOnline: boolean;
  lastSeenAt: string | null;
}

interface DiscoverCoverPickerProps {
  owner: DiscoverCoverOwner;
  photos: DiscoverCoverPhoto[];
  /** Şu anda keşfet kartında kullanılan medya kimliği; yoksa null. */
  coverMediaId: string | null;
  /** Açılışta seçili gelecek fotoğraf (ör. önizlemede görünen slayt). */
  initialMediaId?: string | null;
  onClose: () => void;
  onSaved: (mediaId: string | null, url: string | null) => void;
}

function initialDraftId(
  photos: DiscoverCoverPhoto[],
  coverMediaId: string | null,
  initialMediaId: string | null | undefined
): string | null {
  if (initialMediaId && photos.some((photo) => photo.id === initialMediaId)) {
    return initialMediaId;
  }
  if (coverMediaId && photos.some((photo) => photo.id === coverMediaId)) {
    return coverMediaId;
  }
  return photos[0]?.id ?? null;
}

/**
 * Keşfet kartı resmi seçici: gönderi fotoğrafları arasından seçim yapılırken
 * kartın nasıl görüneceğini canlı animasyonlu bir DiscoverCard önizlemesiyle
 * gösterir. UserPreviewCard'ın içinde tam ekran katman olarak açılır.
 */
export function DiscoverCoverPicker({
  owner,
  photos,
  coverMediaId,
  initialMediaId,
  onClose,
  onSaved,
}: DiscoverCoverPickerProps) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const [draftId, setDraftId] = useState<string | null>(() =>
    initialDraftId(photos, coverMediaId, initialMediaId)
  );
  const [saving, setSaving] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  const [cardScale] = useState(() => new Animated.Value(0.86));
  const [cardOpacity] = useState(() => new Animated.Value(0));

  const cardWidth = Math.min(width * 0.5, 190, height * 0.4 * DISCOVER_CARD_ASPECT);
  const cardHeight = cardWidth / DISCOVER_CARD_ASPECT;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(cardScale, {
        toValue: 1,
        friction: 6,
        tension: 90,
        useNativeDriver: true,
      }),
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  }, [cardScale, cardOpacity]);

  const selectedPhoto = photos.find((photo) => photo.id === draftId) ?? photos[0] ?? null;
  const previewUser: DiscoverUser = {
    id: owner.id,
    publicId: '',
    username: owner.username,
    firstName: owner.firstName,
    lastName: owner.lastName,
    bio: null,
    avatarUrl: owner.avatarUrl,
    countryCode: owner.countryCode,
    gender: null,
    identityVerified: owner.identityVerified,
    identityGender: owner.identityGender,
    pricePerMinute: owner.pricePerMinute,
    createdAt: '',
    coverUrl: selectedPhoto?.url ?? null,
    isOnline: owner.isOnline,
    lastSeenAt: owner.lastSeenAt,
    inCall: false,
    isVip: owner.isVip,
  };

  function selectPhoto(id: string) {
    if (id === draftId || saving) return;
    setDraftId(id);
    setErrorKey(null);
    cardScale.stopAnimation();
    cardScale.setValue(0.9);
    Animated.spring(cardScale, {
      toValue: 1,
      friction: 5,
      tension: 120,
      useNativeDriver: true,
    }).start();
  }

  async function apply(mediaId: string | null) {
    if (saving) return;
    const targetPhoto = mediaId ? photos.find((photo) => photo.id === mediaId) ?? null : null;
    if (mediaId !== null && !targetPhoto) return;
    setSaving(true);
    setErrorKey(null);
    try {
      await setDiscoverCover(mediaId);
      const url = targetPhoto?.url ?? null;
      notifyDiscoverCoverChanged(owner.id, url);
      setSaving(false);
      onSaved(mediaId, url);
      onClose();
    } catch (caught) {
      setErrorKey(toFeedError(caught, 'feed.discoverCoverError').messageKey);
      setSaving(false);
    }
  }

  return (
    <View style={styles.root}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={saving ? undefined : onClose}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.panel}>
        <View style={styles.header}>
          <AppText variant="heading">{t('feed.discoverCoverTitle')}</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={8}
            disabled={saving}
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              pressed ? { opacity: 0.75 } : null,
              saving ? { opacity: 0.4 } : null,
            ]}
          >
            <Ionicons name="close" size={18} color={colors.text} />
          </Pressable>
        </View>

        <AppText variant="small" color={colors.muted} style={styles.hint}>
          {t('feed.discoverCoverHint')}
        </AppText>

        <Animated.View
          style={[
            styles.previewWrap,
            { width: cardWidth, height: cardHeight, opacity: cardOpacity, transform: [{ scale: cardScale }] },
          ]}
          pointerEvents="none"
        >
          <DiscoverCard
            user={previewUser}
            onPress={() => undefined}
            onCall={() => undefined}
            onReport={() => undefined}
            preview
          />
        </Animated.View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.thumbRow}
          style={styles.thumbScroll}
        >
          {photos.map((photo) => {
            const selected = photo.id === selectedPhoto?.id;
            return (
              <Pressable
                key={photo.id}
                accessibilityRole="button"
                accessibilityLabel={t('feed.discoverCoverTitle')}
                accessibilityState={{ selected }}
                disabled={saving}
                onPress={() => selectPhoto(photo.id)}
                style={({ pressed }) => [
                  styles.thumbWrap,
                  selected ? styles.thumbSelected : null,
                  pressed ? { opacity: 0.8 } : null,
                ]}
              >
                <Image
                  source={{ uri: photo.url }}
                  style={styles.thumbImage}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={100}
                  recyclingKey={photo.id}
                />
                {selected ? (
                  <View style={styles.thumbCheck}>
                    <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>

        {errorKey ? <Notice tone="error" message={t(errorKey)} /> : null}

        <View style={styles.actionRow}>
          {coverMediaId ? (
            <Button
              label={t('feed.discoverCoverRemove')}
              variant="secondary"
              disabled={saving}
              onPress={() => void apply(null)}
              style={styles.actionButton}
            />
          ) : null}
          <Button
            label={t('feed.discoverCoverSet')}
            loading={saving}
            disabled={!selectedPhoto}
            onPress={() => {
              if (selectedPhoto) void apply(selectedPhoto.id);
            }}
            style={styles.actionButton}
          />
        </View>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.lg,
      backgroundColor: 'rgba(0,0,0,0.82)',
      zIndex: 20,
    },
    panel: {
      width: '100%',
      maxWidth: 380,
      borderRadius: radius.xl,
      backgroundColor: colors.background,
      padding: spacing.md,
      gap: spacing.sm,
      elevation: 14,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    closeButton: {
      width: 32,
      height: 32,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
    },
    hint: {
      textAlign: 'center',
    },
    previewWrap: {
      alignSelf: 'center',
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: colors.surface,
      shadowColor: '#000000',
      shadowOpacity: 0.28,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 8 },
      elevation: 8,
    },
    thumbScroll: {
      flexGrow: 0,
    },
    thumbRow: {
      gap: spacing.sm,
      paddingHorizontal: 2,
      alignItems: 'center',
    },
    thumbWrap: {
      width: 54,
      height: 54,
      borderRadius: 13,
      overflow: 'hidden',
      borderWidth: 2,
      borderColor: 'transparent',
      backgroundColor: colors.surfaceStrong,
    },
    thumbSelected: {
      borderColor: colors.accent,
    },
    thumbImage: {
      width: '100%',
      height: '100%',
    },
    thumbCheck: {
      position: 'absolute',
      bottom: 2,
      end: 2,
      width: 17,
      height: 17,
      borderRadius: 8.5,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    actionRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    actionButton: {
      flex: 1,
      paddingHorizontal: spacing.sm,
    },
  })
);
