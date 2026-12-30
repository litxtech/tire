import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import type { SupporterTier } from '../types';

type BadgeSize = 'xs' | 'sm' | 'md';

interface SupporterBadgeProps {
  tier: SupporterTier;
  size?: BadgeSize;
  /** Dar alanlarda (sohbet listesi satırı) yalnız madalya ikonu çizilir. */
  iconOnly?: boolean;
}

const TIER_KEYS: Record<SupporterTier, TranslationKey> = {
  bronze: 'supporter.tier.bronze',
  silver: 'supporter.tier.silver',
  gold: 'supporter.tier.gold',
  diamond: 'supporter.tier.diamond',
};

const TIER_STYLE: Record<SupporterTier, { color: string; background: string; icon: 'medal' | 'diamond' }> = {
  bronze: { color: '#C9763F', background: 'rgba(201,118,63,0.16)', icon: 'medal' },
  silver: { color: '#8FA0B5', background: 'rgba(143,160,181,0.18)', icon: 'medal' },
  gold: { color: '#E0A21B', background: 'rgba(224,162,27,0.18)', icon: 'medal' },
  diamond: { color: '#38BDF8', background: 'rgba(56,189,248,0.18)', icon: 'diamond' },
};

const SIZES: Record<BadgeSize, { icon: number; font: number; padH: number; padV: number; gap: number }> = {
  xs: { icon: 11, font: 9.5, padH: 6, padV: 2, gap: 2.5 },
  sm: { icon: 13, font: 10.5, padH: 8, padV: 3, gap: 3 },
  md: { icon: 15, font: 12, padH: 10, padV: 4, gap: 4 },
};

/**
 * Destekçi seviyesi rozeti (Bronz / Gümüş / Altın / Elmas).
 * Son 30 günlük hediye harcamasına göre sunucuda hesaplanır; tam coin bakiyesi
 * hiçbir yerde gösterilmez. Sunucu kapısı (kadın görüntüleyen → erkek hedef)
 * kapalıysa `tier` null gelir ve bu bileşen hiç çizilmez.
 */
export function SupporterBadge({ tier, size = 'sm', iconOnly = false }: SupporterBadgeProps) {
  const { t } = useI18n();
  const style = TIER_STYLE[tier];
  const dims = SIZES[size];
  const label = t(TIER_KEYS[tier]);
  return (
    <View
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: dims.gap,
        paddingHorizontal: iconOnly ? dims.padV + 2 : dims.padH,
        paddingVertical: dims.padV,
        borderRadius: radius.full,
        backgroundColor: style.background,
        borderWidth: 1,
        borderColor: style.color,
        flexShrink: 0,
      }}
    >
      <Ionicons name={style.icon} size={dims.icon} color={style.color} />
      {iconOnly ? null : (
        <AppText
          variant="small"
          color={style.color}
          numberOfLines={1}
          style={{ fontSize: dims.font, fontWeight: '800' }}
        >
          {label}
        </AppText>
      )}
    </View>
  );
}
