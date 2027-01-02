import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing, type ThemeMode } from '@/constants/theme';
import type { CoinPackageCardPalette } from '@/features/coins/components/CoinPackageCard';
import type { CoinPackage } from '@/features/coins/packages';
import { PACKAGE_NAME_KEYS } from '@/features/wallet/ui';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import { useCoinCardMotion } from './useCoinCardMotion';

/**
 * Vurgu gradyanı tema kimliğinden gelir: pembe temada canlı gül, koyu temada
 * mavi, açık temada menekşe. Metinler her zaman gradyan üzerinde beyazdır,
 * böylece WCAG AA kontrastı korunur.
 */
const HERO_GRADIENTS: Record<ThemeMode, [string, string]> = {
  pink: ['#FF4D94', '#AE0054'],
  dark: ['#37A9F5', '#0A5FA8'],
  light: ['#7A7AF3', '#3B35C0'],
};

interface CoinHeroPackageProps {
  pkg: CoinPackage;
  displayPrice: string;
  configured: boolean;
  buying: boolean;
  /** Mağaza kataloğunda fiyatı olmayan SKU: vitrin durur ama satın alma kapalıdır. */
  unavailable?: boolean;
  onBuy: () => void;
  palette: CoinPackageCardPalette;
  /** En verimsiz pakete göre avantaj yüzdesi; gerçek bir fark varsa gösterilir. */
  valuePercent?: number | null;
  mode: ThemeMode;
  /** Vitrin görünür durumda mı? Modal her açılışta giriş animasyonu oynar. */
  active?: boolean;
}

/**
 * Satın alma sayfasının birinci vitrini: öne çıkan paket tam genişlikte,
 * gradyan zeminde, tek dokunuşla alınır. Büyük coin tutarı ve beyaz satın alma
 * çubuğu gözün ilk gittiği yerdir; ışık süzülmesi, nabız atan arka plan ve
 * yüzen coin filigranı vitrini canlı tutar.
 */
export function CoinHeroPackage({
  pkg,
  displayPrice,
  configured,
  buying,
  unavailable = false,
  onBuy,
  palette,
  valuePercent,
  mode,
  active = true,
}: CoinHeroPackageProps) {
  const { t, locale, isRTL } = useI18n();
  const isAndroid = Platform.OS === 'android';
  const title = PACKAGE_NAME_KEYS[pkg.code] ? t(PACKAGE_NAME_KEYS[pkg.code]) : pkg.name;
  const gradient = HERO_GRADIENTS[mode] ?? HERO_GRADIENTS.pink;
  const { enter, shine, glow, float, scale, onPressIn, onPressOut } = useCoinCardMotion({
    active,
    highlighted: true,
    index: 0,
  });
  const opacity = unavailable ? Animated.multiply(enter, 0.62) : enter;

  return (
    <Animated.View
      style={[
        styles.wrap,
        {
          shadowColor: palette.shadow,
          backgroundColor: gradient[1],
          opacity,
          transform: [
            {
              translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }),
            },
            { scale },
          ],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} · ${formatNumberValue(pkg.totalCoins, locale)} ${t(
          'wallet.coinUnit'
        )} · ${displayPrice} · ${t('wallet.buy')}`}
        accessibilityState={{ disabled: !configured || buying || unavailable }}
        disabled={!configured || buying || unavailable}
        onPress={onBuy}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={styles.pressable}
      >
        <LinearGradient
          colors={gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.body}
        >
          <Animated.View
            pointerEvents="none"
            style={[
              styles.glowTop,
              {
                opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
                transform: [
                  { scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.12] }) },
                ],
              },
            ]}
          />
          <View pointerEvents="none" style={styles.glowBottom} />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.glowCoin,
              {
                transform: [
                  {
                    translateY: float.interpolate({ inputRange: [0, 1], outputRange: [-6, 6] }),
                  },
                  {
                    rotate: float.interpolate({ inputRange: [0, 1], outputRange: ['-6deg', '6deg'] }),
                  },
                ],
              },
            ]}
          >
            <Ionicons name="disc" size={98} color="rgba(255,255,255,0.12)" />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.shine,
              {
                opacity: shine.interpolate({
                  inputRange: [0, 0.12, 0.88, 1],
                  outputRange: [0, 0.55, 0.55, 0],
                }),
                transform: [
                  {
                    translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-220, 460] }),
                  },
                  { rotate: '16deg' },
                ],
              },
            ]}
          />

          <View style={styles.topRow}>
            <View style={styles.ribbon}>
              <Ionicons name="star" size={11} color="#FFFFFF" />
              <AppText variant="small" color="#FFFFFF" numberOfLines={1} style={styles.ribbonText}>
                {t('wallet.popular')}
              </AppText>
            </View>
            {valuePercent ? (
              <View style={styles.valueBadge}>
                <Ionicons name="trending-up" size={11} color="#3B2A00" />
                <AppText variant="small" color="#3B2A00" numberOfLines={1} style={styles.valueText}>
                  {t(isAndroid ? 'wallet.bestValueCheaper' : 'wallet.bestValue', {
                    percent: valuePercent,
                  })}
                </AppText>
              </View>
            ) : null}
          </View>

          <View style={styles.amountRow}>
            <View style={styles.coinBadge}>
              <Ionicons name="disc" size={19} color="#FFFFFF" />
            </View>
            <AppText
              color="#FFFFFF"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={styles.amount}
            >
              {formatNumberValue(pkg.totalCoins, locale)}
            </AppText>
            <AppText variant="small" color="rgba(255,255,255,0.86)" style={styles.unit}>
              {t('wallet.coinUnit')}
            </AppText>
          </View>

          <View style={styles.metaRow}>
            {pkg.bonusCoins > 0 ? (
              <View style={styles.chip}>
                <Ionicons name="sparkles" size={11} color="#FFFFFF" />
                <AppText variant="small" color="#FFFFFF" numberOfLines={1} style={styles.chipText}>
                  {t(isAndroid ? 'wallet.plusExtraCoins' : 'wallet.plusBonus', {
                    count: formatNumberValue(pkg.bonusCoins, locale),
                  })}
                </AppText>
              </View>
            ) : null}
            <AppText variant="small" color="rgba(255,255,255,0.82)" numberOfLines={1} style={styles.title}>
              {title}
            </AppText>
          </View>

          {configured && !unavailable ? (
            <View style={[styles.cta, { backgroundColor: '#FFFFFF' }]}>
              {buying ? (
                <ActivityIndicator size="small" color={palette.accent} />
              ) : (
                <>
                  <AppText
                    color={palette.accent}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                    style={styles.ctaPrice}
                  >
                    {displayPrice}
                  </AppText>
                  <View style={styles.ctaDivider} />
                  <AppText color={palette.accent} numberOfLines={1} style={styles.ctaLabel}>
                    {t('wallet.buy')}
                  </AppText>
                  <Ionicons
                    name={isRTL ? 'arrow-back' : 'arrow-forward'}
                    size={16}
                    color={palette.accent}
                  />
                </>
              )}
            </View>
          ) : (
            <View style={styles.lockRow}>
              <Ionicons name="lock-closed" size={11} color="rgba(255,255,255,0.86)" />
              <AppText variant="small" color="rgba(255,255,255,0.86)" numberOfLines={1}>
                {unavailable ? t('wallet.packageNotOnSale') : t('wallet.paymentPending')}
              </AppText>
            </View>
          )}
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.xl,
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  pressable: {
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  body: {
    gap: 10,
    padding: spacing.lg,
  },
  glowTop: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255,255,255,0.14)',
    top: -58,
    end: -40,
  },
  glowBottom: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(255,255,255,0.08)',
    bottom: -78,
    start: -46,
  },
  glowCoin: {
    position: 'absolute',
    end: 10,
    top: 30,
  },
  shine: {
    position: 'absolute',
    top: -40,
    bottom: -40,
    width: 74,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    minHeight: 22,
  },
  ribbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.24)',
  },
  ribbonText: {
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  valueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: '#FFD86B',
  },
  valueText: {
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  coinBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  amount: {
    flexShrink: 1,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '900',
    letterSpacing: -0.9,
  },
  unit: {
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.20)',
  },
  chipText: {
    fontWeight: '700',
  },
  title: {
    flexShrink: 1,
    fontWeight: '700',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  ctaPrice: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  ctaDivider: {
    width: 1,
    height: 16,
    backgroundColor: 'rgba(0,0,0,0.14)',
  },
  ctaLabel: {
    fontSize: 14.5,
    lineHeight: 18,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
});
