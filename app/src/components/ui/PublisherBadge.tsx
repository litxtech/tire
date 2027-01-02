import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { AppText } from './AppText';
import { useFeature } from '@/features/featureControls';
import { useI18n } from '@/i18n';

type PublisherBadgeSize = 'xs' | 'sm' | 'md';

interface PublisherBadgeProps {
  size?: PublisherBadgeSize;
  /** Yalnızca video kamera ikonu göster (dar alanlar için). */
  iconOnly?: boolean;
  style?: StyleProp<ViewStyle>;
}

const SIZES: Record<
  PublisherBadgeSize,
  { icon: number; font: number; padH: number; padV: number; gap: number }
> = {
  xs: { icon: 9, font: 8, padH: 5, padV: 1.5, gap: 2 },
  sm: { icon: 11, font: 9.5, padH: 6.5, padV: 2.5, gap: 3 },
  md: { icon: 14, font: 12, padH: 10, padV: 4, gap: 4 },
};

// Sigo canlı yayın markası: mor → fuşya degrade, ince ışık çerçevesi.
const PUBLISHER_GRADIENT = ['#8B5CF6', '#7C3AED', '#DB2777'] as const;
const PUBLISHER_BORDER = 'rgba(255,255,255,0.38)';

/**
 * Onaylı Sigo yayıncılarına verilen "Yayıncı" unvanı rozeti. Sunucu
 * doğrulamalı `profiles.is_publisher` / `profile.isPublisher` bayrağına göre
 * gösterilmelidir; bileşen kendi başına yetki kontrolü yapmaz.
 */
export const PublisherBadge = memo(function PublisherBadge({
  size = 'sm',
  iconOnly = false,
  style,
}: PublisherBadgeProps) {
  const { t } = useI18n();
  const enabled = useFeature('publisher.badge');
  const dims = SIZES[size];

  if (!enabled) return null;

  return (
    <LinearGradient
      colors={[...PUBLISHER_GRADIENT]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: dims.gap,
          paddingHorizontal: iconOnly ? dims.padV + 2 : dims.padH,
          paddingVertical: dims.padV,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: PUBLISHER_BORDER,
          alignSelf: 'flex-start',
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Ionicons name="videocam" size={dims.icon} color="#FFFFFF" />
      {iconOnly ? null : (
        <AppText
          color="#FFFFFF"
          numberOfLines={1}
          style={{
            fontSize: dims.font,
            lineHeight: Math.round(dims.font * 1.3),
            fontWeight: '900',
            letterSpacing: 0.3,
          }}
        >
          {t('publisher.badge')}
        </AppText>
      )}
    </LinearGradient>
  );
});
