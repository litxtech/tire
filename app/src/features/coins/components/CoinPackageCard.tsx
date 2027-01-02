import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import type { CoinPackage } from '@/features/coins/packages';
import { PACKAGE_NAME_KEYS } from '@/features/wallet/ui';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import { useCoinCardMotion } from './useCoinCardMotion';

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
  /** Öne çıkan kart gradyanının koyu ucu (verilmezse accent tek başına kullanılır). */
  accentDeep?: string;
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
  /** Izgaradaki sıra: giriş animasyonu kartları sırayla canlandırır. */
  index?: number;
  /** Kart görünür durumda mı? Modal kapanınca giriş animasyonu sıfırlanır. */
  active?: boolean;
}

/**
 * İki sütunlu ızgarada kullanılan Telegram tarzı paket kartı.
 *
 * Yuvarlak hatlı, gradyan zeminli kartta solda yuvarlak coin amblemi, ortada
 * büyük coin tutarı ve bonus/avantaj çipleri, altta fiyat ve yuvarlak satın
 * alma düğmesi bulunur. Öne çıkan kartta ışık süzülmesi ve nabız atan arka
 * plan, tüm kartlarda kademeli giriş ve basınca yaylı küçülme vardır. Kartın
 * tamamı tek dokunma hedefidir; metinler taşmaz.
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
  index = 0,
  active = true,
}: CoinPackageCardProps) {
  const { t, locale, isRTL } = useI18n();
  const isAndroid = Platform.OS === 'android';
  const highlighted = pkg.highlighted;
  const title = PACKAGE_NAME_KEYS[pkg.code] ? t(PACKAGE_NAME_KEYS[pkg.code]) : pkg.name;
  const popularLabel = t('wallet.popular');
  const { enter, shine, glow, float, scale, onPressIn, onPressOut } = useCoinCardMotion({
    active,
    highlighted,
    index,
  });

  // Öne çıkan paketin adı zaten "Popüler" olduğunda kurdele ile çift yazılmaz.
  const showTitle =
    !highlighted || title.trim().toLowerCase() !== popularLabel.trim().toLowerCase();
  const titleColor = highlighted ? palette.onAccent : palette.ink;
  const secondaryColor = highlighted ? 'rgba(255,255,255,0.82)' : palette.inkSecondary;
  const mutedColor = highlighted ? 'rgba(255,255,255,0.72)' : palette.muted;
  const onAccentSoft = 'rgba(255,255,255,0.22)';
  const gradient = highlighted
    ? ([palette.accent, palette.accentDeep ?? palette.accent] as const)
    : ([palette.card, palette.coinSoft] as const);
  const opacity = unavailable ? Animated.multiply(enter, 0.62) : enter;

  return (
    <Animated.View
      style={[
        styles.cell,
        {
          opacity,
          shadowColor: palette.shadow,
          backgroundColor: highlighted ? palette.accent : palette.card,
          transform: [
            {
              translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }),
            },
            { scale },
          ],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('wallet.buy')} · ${title} · ${displayPrice}`}
        accessibilityState={{ disabled: !configured || buying || unavailable }}
        disabled={!configured || buying || unavailable}
        onPress={onBuy}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[
          styles.card,
          {
            borderColor: highlighted ? 'rgba(255,255,255,0.16)' : palette.border,
            shadowColor: palette.shadow,
          },
        ]}
      >
        <LinearGradient
          colors={gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        {highlighted ? (
          <>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.glowTop,
                {
                  opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
                  transform: [
                    {
                      scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.12] }),
                    },
                  ],
                },
              ]}
            />
            <View pointerEvents="none" style={styles.glowBottom} />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.shine,
                {
                  opacity: shine.interpolate({
                    inputRange: [0, 0.12, 0.88, 1],
                    outputRange: [0, 0.6, 0.6, 0],
                  }),
                  transform: [
                    {
                      translateX: shine.interpolate({
                        inputRange: [0, 1],
                        outputRange: [-150, 250],
                      }),
                    },
                    { rotate: '16deg' },
                  ],
                },
              ]}
            />
          </>
        ) : (
          <View
            pointerEvents="none"
            style={[styles.softOrb, { backgroundColor: palette.coinSoft }]}
          />
        )}

        <Animated.View
          pointerEvents="none"
          style={[
            styles.watermark,
            {
              opacity: highlighted ? 0.16 : 0.12,
              transform: [
                {
                  translateY: float.interpolate({ inputRange: [0, 1], outputRange: [-4, 4] }),
                },
                {
                  rotate: float.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['-8deg', '8deg'],
                  }),
                },
              ],
            },
          ]}
        >
          <Ionicons name="disc" size={76} color={highlighted ? '#FFFFFF' : palette.coin} />
        </Animated.View>

        <View style={styles.topRow}>
          <View
            style={[
              styles.emblem,
              {
                backgroundColor: highlighted ? onAccentSoft : palette.coinSoft,
                borderColor: highlighted ? 'rgba(255,255,255,0.3)' : palette.border,
              },
            ]}
          >
            <Ionicons
              name="disc"
              size={18}
              color={highlighted ? palette.onAccent : palette.coin}
            />
          </View>
          {showTitle ? (
            <AppText variant="small" color={titleColor} numberOfLines={1} style={styles.name}>
              {title}
            </AppText>
          ) : (
            <View style={{ flex: 1 }} />
          )}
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

        <View style={styles.amountBlock}>
          <View style={styles.amountRow}>
            <AppText
              color={titleColor}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.62}
              style={styles.amount}
            >
              {formatNumberValue(pkg.totalCoins, locale)}
            </AppText>
            <AppText variant="small" color={secondaryColor} style={styles.unit}>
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
                  {t(isAndroid ? 'wallet.plusExtraCoins' : 'wallet.plusBonus', {
                    count: formatNumberValue(pkg.bonusCoins, locale),
                  })}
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
                  {t(isAndroid ? 'wallet.bestValueCheaper' : 'wallet.bestValue', {
                    percent: valuePercent,
                  })}
                </AppText>
              </View>
            ) : null}

            {pkg.bonusCoins === 0 && !valuePercent ? (
              <AppText variant="small" color={mutedColor} numberOfLines={1}>
                {t('wallet.noBonus')}
              </AppText>
            ) : null}
          </View>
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
            {/* Satışta olmayan pakette uydurma fiyat gösterilmez; alttaki kilit
                satırı durumu söyler. */}
            {unavailable ? '—' : displayPrice}
          </AppText>
          <View
            style={[
              styles.buyButton,
              {
                backgroundColor: highlighted ? palette.onAccent : palette.accent,
                shadowColor: palette.shadow,
              },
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
                size={17}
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
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cell: {
    flexBasis: '47%',
    flexGrow: 1,
    borderRadius: radius.xl,
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  card: {
    flex: 1,
    minHeight: 178,
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  glowTop: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(255,255,255,0.18)',
    top: -48,
    end: -38,
  },
  glowBottom: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255,255,255,0.1)',
    bottom: -66,
    start: -42,
  },
  softOrb: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    top: -44,
    end: -36,
    opacity: 0.8,
  },
  shine: {
    position: 'absolute',
    top: -36,
    bottom: -36,
    width: 54,
    backgroundColor: 'rgba(255,255,255,0.32)',
  },
  watermark: {
    position: 'absolute',
    end: -16,
    bottom: -20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 34,
  },
  emblem: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  name: {
    flexShrink: 1,
    fontSize: 12.5,
    lineHeight: 16,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  ribbon: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.24)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  ribbonText: {
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  amountBlock: {
    gap: 6,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 5,
  },
  amount: {
    flexShrink: 1,
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '900',
    letterSpacing: -0.7,
  },
  unit: {
    fontWeight: '700',
    marginBottom: 4,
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
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  buyButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.24,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
