import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

interface CallPriceChipProps {
  /** Dakika başına coin fiyatı. Bilinmiyorsa veya ücretsizse çizilmez. */
  price: number | null | undefined;
}

/**
 * Arama butonunun yanında duran dakikalık coin fiyatı: "bu kullanıcıyı aramak
 * ne kadar". Fiyat, sohbet açılışındaki rozet isteğindeki `profiles` satırından
 * gelir (ayrı bir ağ isteği üretmez); ücretsiz profillerde göstergemiz yoktur
 * çünkü aramanın bedeli yoktur.
 */
export function CallPriceChip({ price }: CallPriceChipProps) {
  const { t } = useI18n();
  if (!price || price <= 0) return null;
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={t('discover.pricePerMinute', { price })}
      style={styles.chip}
    >
      <Ionicons name="logo-bitcoin" size={13} color={colors.coin} />
      <AppText variant="caption" color={colors.coin} style={styles.value}>
        {t('calls.pricePerMinuteShort', { price })}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'center',
    height: 24,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.coinSoft,
  },
  value: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
  },
});
