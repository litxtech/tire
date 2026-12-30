import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import { SPEED_TIER_COLOR, speedTier, type SpeedTier } from './speed';

const QUALITY_LABEL: Record<SpeedTier, TranslationKey> = {
  good: 'network.quality.good',
  medium: 'network.quality.medium',
  weak: 'network.quality.weak',
};

interface PeerNetworkChipProps {
  /** Karşı tarafın kendi cihazından bildirdiği indirme hızı (Mbps). */
  mbps: number;
  /** 'glass': koyu cam kartlar (tanıtım kartı), 'themed': temalı sayfalar. */
  variant?: 'glass' | 'themed';
}

/**
 * Kullanıcı penceresinde karşı tarafın internet durumunu gösteren rozet.
 *
 * Değer, kullanıcının kendi cihazındaki hız ölçümünden gelir (presence kalp
 * atışıyla sunucuya bildirilir, ek istek yok). Yerel göstergedeki renk ve
 * kalite eşikleriyle birebir aynıdır: yeşil iyi, sarı orta, kırmızı zayıf.
 * Hız verisi yoksa bileşen hiç çizilmez (çağıran taraf kontrol eder).
 */
export const PeerNetworkChip = memo(function PeerNetworkChip({
  mbps,
  variant = 'glass',
}: PeerNetworkChipProps) {
  const { t, formatNumber } = useI18n();
  const tier = speedTier(mbps);
  const color = SPEED_TIER_COLOR[tier];
  const speedText = `${formatNumber(mbps, {
    minimumFractionDigits: mbps >= 10 ? 0 : 1,
    maximumFractionDigits: mbps >= 10 ? 0 : 1,
  })} Mbps`;
  const qualityText = t(QUALITY_LABEL[tier]);
  const themed = variant === 'themed';

  return (
    <View
      accessible
      accessibilityLabel={t('network.speedA11y', { speed: speedText, quality: qualityText })}
      style={[styles.chip, themed ? styles.chipThemed : styles.chipGlass]}
    >
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText style={[styles.text, themed ? { color: colors.textSecondary } : null]}>
        {speedText} · {qualityText}
      </AppText>
    </View>
  );
});

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    minHeight: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  chipGlass: {
    backgroundColor: 'rgba(255,255,255,0.13)',
  },
  chipThemed: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  text: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.9)',
  },
});
