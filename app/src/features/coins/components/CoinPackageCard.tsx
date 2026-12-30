import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import type { CoinPackage } from '@/features/coins/packages';
import { PACKAGE_NAME_KEYS } from '@/features/wallet/ui';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';

/**
 * Paket kartının renk dili. Satın alma sayfası aktif temadan, cüzdan ise kendi
 * pembe marka dilinden beslenir; kart aynı kalır.
 */
export interface CoinPackageCardPalette {
  card: string;
  border: string;
  ink: string;
  inkSecondary: string;
  muted: string;
  accent: string;
  onAccent: string;
  coin: string;
  coinSoft: string;
  bonusBg: string;
  bonusText: string;
  shadow: string;
}

interface CoinPackageCardProps {
  pkg: CoinPackage;
  displayPrice: string;
  configured: boolean;
  buying: boolean;
  /** Mağaza kataloğunda fiyatı olmayan SKU: kart durur ama satın alma kapalıdır. */
  unavailable?: boolean;
  onBuy: () => void;
  palette: CoinPackageCardPalette;
  /** Liste içindeki en verimsiz pakete göre avantaj yüzdesi (varsa rozet olur). */
  valuePercent?: number | null;
}

/**
 * İki sütunlu ızgarada kullanılan modern paket kartı: büyük coin tutarı, bonus
 * rozeti, solda fiyat ve sağda yuvarlak satın alma düğmesi. Kartın tamamı
 * dokunma hedefidir; uzun "temel coin · bonus" satırı kaldırıldığı için hiçbir
 * metin kırpılmaz.
 */
export function CoinPackageCard({
  pkg,
  displayPrice,
  configured,
  buying,
  unavailable = false,
  onBuy,
  palette,
  valuePercent,
}: CoinPackageCardProps) {
  const { t, locale, isRTL } = useI18n();
  const highlighted = pkg.highlighted;
  const title = PACKAGE_NAME_KEYS[pkg.code] ? t(PACKAGE_NAME_KEYS[pkg.code]) : pkg.name;
  const popularLabel = t('wallet.popular');
  // Öne çıkan paketin adı zaten "Popüler" olduğunda kurdele ile çift yazılmaz.
  const showTitle =
    !highlighted || title.trim().toLowerCase() !== popularLabel.trim().toLowerCase();
  const titleColor = highlighted ? palette.onAccent : palette.ink;
  const secondaryColor = highlighted ? 'rgba(255,255,255,0.82)' : palette.inkSecondary;
  const mutedColor = highlighted ? 'rgba(255,255,255,0.72)' : palette.muted;
  const onAccentSoft = 'rgba(255,255,255,0.22)';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('wallet.buy')} · ${title} · ${displayPrice}`}
      accessibilityState={{ disabled: !configured || buying || unavailable }}
      disabled={!configured || buying || unavailable}
      onPress={onBuy}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: highlighted ? palette.accent : palette.card,
          borderColor: highlighted ? palette.accent : palette.border,
          shadowColor: palette.shadow,
          opacity: unavailable ? 0.62 : 1,
        },
        pressed ? styles.pressed : null,
      ]}
    >
      {highlighted ? (
        <>
          <View pointerEvents="none" style={styles.glowTop} />
          <View pointerEvents="none" style={styles.glowBottom} />
        </>
      ) : null}

      <View style={styles.topRow}>
        {showTitle ? (
          <AppText
            variant="small"
            color={titleColor}
            numberOfLines={1}
            style={styles.name}
          >
            {title}
          </AppText>
        ) : null}
        {highlighted ? (
          <View style={styles.ribbon}>
            <Ionicons name="star" size={10} color={palette.onAccent} />
            <AppText
              variant="small"
              color={palette.onAccent}
              numberOfLines={1}
              style={styles.ribbonText}
            >
              {popularLabel}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.amountRow}>
        <View
          style={[
            styles.coinBadge,
            { backgroundColor: highlighted ? onAccentSoft : palette.coinSoft },
          ]}
        >
          <Ionicons
            name="disc"
            size={14}
            color={highlighted ? palette.onAccent : palette.coin}
          />
        </View>
        <AppText
          color={titleColor}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={styles.amount}
        >
          {formatNumberValue(pkg.totalCoins, locale)}
        </AppText>
        <AppText variant="small" color={secondaryColor}>
          {t('wallet.coinUnit')}
        </AppText>
      </View>

      <View style={styles.chipsRow}>
        {pkg.bonusCoins > 0 ? (
          <View
            style={[
              styles.chip,
              { backgroundColor: highlighted ? onAccentSoft : palette.bonusBg },
            ]}
          >
            <Ionicons
              name="sparkles"
              size={10}
              color={highlighted ? palette.onAccent : palette.bonusText}
            />
            <AppText
              variant="small"
              color={highlighted ? palette.onAccent : palette.bonusText}
              numberOfLines={1}
              style={styles.chipText}
            >
              {t('wallet.plusBonus', { count: formatNumberValue(pkg.bonusCoins, locale) })}
            </AppText>
          </View>
        ) : null}

        {valuePercent ? (
          <View
            style={[
              styles.chip,
              { backgroundColor: highlighted ? onAccentSoft : palette.coinSoft },
            ]}
          >
            <Ionicons
              name="trending-up"
              size={10}
              color={highlighted ? palette.onAccent : palette.coin}
            />
            <AppText
              variant="small"
              color={highlighted ? palette.onAccent : palette.coin}
              numberOfLines={1}
              style={styles.chipText}
            >
              {t('wallet.bestValue', { percent: valuePercent })}
            </AppText>
          </View>
        ) : null}

        {pkg.bonusCoins === 0 && !valuePercent ? (
          <AppText variant="small" color={mutedColor} numberOfLines={1}>
            {t('wallet.noBonus')}
          </AppText>
        ) : null}
      </View>

      <View style={styles.spacer} />

      <View style={styles.bottomRow}>
        <AppText
          color={titleColor}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.65}
          style={styles.price}
        >
          {/* Satışta olmayan pakette uydurma fiyat gösterilmez; altındaki kilit
              satırı durumu söyler. */}
          {unavailable ? '—' : displayPrice}
        </AppText>
        <View
          style={[
            styles.buyButton,
            { backgroundColor: highlighted ? palette.onAccent : palette.accent },
          ]}
        >
          {buying ? (
            <ActivityIndicator
              size="small"
              color={highlighted ? palette.accent : palette.onAccent}
            />
          ) : (
            <Ionicons
              name={isRTL ? 'arrow-back' : 'arrow-forward'}
              size={16}
              color={highlighted ? palette.accent : palette.onAccent}
            />
          )}
        </View>
      </View>

      {buying ? (
        <AppText variant="small" color={mutedColor} numberOfLines={1}>
          {t('wallet.paymentStarting')}
        </AppText>
      ) : unavailable ? (
        <View style={styles.lockRow}>
          <Ionicons name="lock-closed" size={10} color={mutedColor} />
          <AppText variant="small" color={mutedColor} numberOfLines={1}>
            {t('wallet.packageNotOnSale')}
          </AppText>
        </View>
      ) : !configured ? (
        <View style={styles.lockRow}>
          <Ionicons name="lock-closed" size={10} color={mutedColor} />
          <AppText variant="small" color={mutedColor} numberOfLines={1}>
            {t('wallet.paymentPending')}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 164,
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.98 }],
  },
  glowTop: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.16)',
    top: -44,
    end: -34,
  },
  glowBottom: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.1)',
    bottom: -62,
    start: -38,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    minHeight: 20,
  },
  name: {
    flexShrink: 1,
    fontSize: 12.5,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  ribbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.24)',
  },
  ribbonText: {
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  coinBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amount: {
    flexShrink: 1,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    maxWidth: '100%',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  chipText: {
    flexShrink: 1,
    fontWeight: '700',
  },
  spacer: {
    flex: 1,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  price: {
    flexShrink: 1,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  buyButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
