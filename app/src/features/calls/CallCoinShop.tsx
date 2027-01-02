import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import {
  getCampaignAttributionCode,
  hydrateCampaignAttribution,
} from '@/features/campaigns/campaignAttribution';
import { fetchCoinPackages } from '@/features/coins/api';
import { useCoinCardMotion } from '@/features/coins/components/useCoinCardMotion';
import type { CoinPackage } from '@/features/coins/packages';
import type { CoinWallet } from '@/features/coins/types';
import { useCoinPackagePricing } from '@/features/coins/useCoinPackagePricing';
import { fetchPaymentConfig, type PaymentConfig } from '@/features/payments/api';
import { useCoinBilling } from '@/features/payments/useCoinBilling';
import { startCardCheckout } from '@/features/payments/checkoutFlow';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';

type NoticeTone = 'info' | 'success' | 'error';

interface CallCoinShopProps {
  visible: boolean;
  onClose: () => void;
  play: ReturnType<typeof useCoinBilling>;
  wallet: CoinWallet | null;
  onWalletRefresh: () => void;
  /**
   * Kart ödemesi sunucuda onaylandığında çağrılır. Görüşme sahnesi burada
   * bakiyeyi günceller ve faturalama uyarısını hemen tazeler; verilmezse
   * yalnız cüzdan tazelenir.
   */
  onPurchaseComplete?: () => void;
  purchaseVersion: number;
  /**
   * Aktif 1:1 gÃ¶rÃ¼ÅŸmenin kimliÄŸi. YalnÄ±zca kullanÄ±cÄ± gÃ¶rÃ¼ÅŸme sÄ±rasÄ±nda paket
   * satÄ±n alÄ±rken gÃ¶nderilir; sunucu bu paketi gÃ¶rÃ¼ÅŸmenin karÅŸÄ± tarafÄ±na
   * (satÄ±ÅŸÄ± yaptÄ±ran tarafa) atfeder. YayÄ±n (live) odasÄ±ndan gelinirse boÅŸtur.
   */
  callId?: string | null;
  /**
   * MaÄŸaza Ã¶deme sayfasÄ± (Google Play / App Store satÄ±n alma sayfasÄ±)
   * aÃ§Ä±lmadan hemen Ã¶nce Ã§aÄŸrÄ±lÄ±r. GÃ¶rÃ¼ÅŸme ve yayÄ±n sahneleri bu anda kamera
   * duraklatmasÄ±nÄ± askÄ±ya alÄ±r: Ã¶deme sayfasÄ± uygulamayÄ± kÄ±sa sÃ¼re duraklatÄ±r
   * ve duraklatma kamera kapatÄ±lÄ±rsa satÄ±n alma sÄ±rasÄ±nda gÃ¶rÃ¼ntÃ¼ kaybolur.
   */
  onPurchaseStart?: () => void;
}

const PACKAGE_NAME_KEYS: Record<string, TranslationKey> = {
  mini: 'wallet.package.mini',
  starter: 'wallet.package.starter',
  standard: 'wallet.package.standard',
  popular: 'wallet.package.popular',
  premium: 'wallet.package.premium',
  vip: 'wallet.package.vip',
};

export function CallCoinShop({
  visible,
  onClose,
  play,
  wallet,
  onWalletRefresh,
  onPurchaseComplete,
  purchaseVersion,
  callId = null,
  onPurchaseStart,
}: CallCoinShopProps) {
  const { t, formatNumber } = useI18n();
  const pricing = useCoinPackagePricing();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const [packages, setPackages] = useState<CoinPackage[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: NoticeTone; key: TranslationKey } | null>(null);

  const lastPurchaseVersion = useRef(purchaseVersion);
  useEffect(() => {
    if (!visible) return;
    void hydrateCampaignAttribution();
    if (lastPurchaseVersion.current !== purchaseVersion) {
      lastPurchaseVersion.current = purchaseVersion;
      setTimeout(() => setNotice({ tone: 'success', key: 'calls.coinSuccess' }), 0);
      void onWalletRefresh();
    }
  }, [purchaseVersion, visible, onWalletRefresh]);

  // MaÄŸaza hatalarÄ± yeni olay kimliÄŸiyle gelir; eski hata yeniden gÃ¶sterilmez.
  const lastErrorVersion = useRef(play.errorEvent?.version ?? 0);
  useEffect(() => {
    const event = play.errorEvent;
    if (!event || event.version === lastErrorVersion.current) return;
    lastErrorVersion.current = event.version;
    if (!visible) return;
    if (event.code === 'verify') {
      setTimeout(() => setNotice({ tone: 'error', key: 'calls.coinVerifyFailed' }), 0);
    } else if (event.code === 'pending') {
      setTimeout(() => setNotice({ tone: 'info', key: 'wallet.purchasePending' }), 0);
    } else if (event.code === 'failed') {
      setTimeout(() => setNotice({ tone: 'error', key: 'calls.coinFailed' }), 0);
    }
  }, [visible, play.errorEvent]);

  const loadPackages = useCallback(async () => {
    setPackagesLoading(true);
    try {
      const [nextPackages, nextConfig] = await Promise.all([
        fetchCoinPackages(),
        fetchPaymentConfig().catch(() => null),
      ]);
      setPackages(nextPackages);
      setPaymentConfig(nextConfig);
    } catch {
      // Paketler yÃ¼klenemezse kullanÄ±cÄ±ya bilgi verilir.
    } finally {
      setPackagesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    if (packages.length === 0) setTimeout(() => void loadPackages(), 0);
  }, [visible, packages.length, loadPackages]);

  const configured = paymentConfig?.configured === true || play.available;
  const storeCurrency =
    Object.values(play.priceByCode)
      .map((entry) => entry.currency?.trim().toUpperCase())
      .find((currency) => Boolean(currency)) ?? null;
  const showPriceNote =
    (pricing.displayCurrency !== 'USD' && Boolean(pricing.fxRate)) ||
    (Boolean(storeCurrency) && storeCurrency !== pricing.displayCurrency);

  const handleBuy = useCallback(
    async (pkg: CoinPackage) => {
      setNotice(null);
      const campaignCode = getCampaignAttributionCode();
      if (play.available) {
        // GÃ¶rÃ¼ÅŸme iÃ§i maÄŸaza satÄ±n alÄ±mÄ±: maÄŸaza isteÄŸi asenkrondur, gÃ¶rÃ¼ÅŸme
        // kimliÄŸi doÄŸrulama tamamlanana kadar bekletilen ref Ã¼zerinden iletilir.
        // Ã–deme sayfasÄ± uygulamayÄ± duraklatacaÄŸÄ± iÃ§in kamera askÄ±sÄ± burada
        // baÅŸlatÄ±lÄ±r (bkz. CallStage/LiveStage AppState dinleyicileri).
        onPurchaseStart?.();
        play.buy(
          pkg,
          callId || campaignCode
            ? {
                ...(callId ? { callId } : {}),
                ...(campaignCode ? { campaignCode } : {}),
              }
            : undefined
        );
        return;
      }
      if (!paymentConfig?.configured) {
        setNotice({ tone: 'info', key: 'calls.coinUnavailable' });
        return;
      }
      setBuyingId(pkg.id);
      // GÃ¶rÃ¼ÅŸme sÄ±rasÄ±nda coini biten kullanÄ±cÄ± bu yÃ¼zeydeydi: sipariÅŸ
      // aÃ§Ä±lÄ±yor ama Ã¶deme sayfasÄ± hiÃ§ aÃ§Ä±lmÄ±yordu. Ortak akÄ±ÅŸ baÄŸlandÄ±.
      try {
        await startCardCheckout(
          pkg,
          {
            surface: 'call_shop',
            provider: paymentConfig.provider ?? null,
            callId: callId ?? null,
            ...(campaignCode ? { campaignCode } : {}),
          },
          {
            onNotice: (next) => setNotice({ tone: next.tone, key: next.message }),
            onPaid: () => {
              if (onPurchaseComplete) onPurchaseComplete();
              else void onWalletRefresh();
            },
          }
        );
      } finally {
        setBuyingId(null);
      }
    },
    [callId, onPurchaseComplete, onPurchaseStart, onWalletRefresh, paymentConfig, play]
  );

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!visible) return null;

  // Sabit geniÅŸlik yerine ekrana orantÄ±lÄ±: dar telefonlarda taÅŸmaz, geniÅŸ
  // ekranlarda 360dp Ã¼zerinde durur, kenarda her zaman video ÅŸeridi kalÄ±r.
  const panelWidth = Math.min(360, Math.round(width * 0.86));

  return (
    <View style={styles.backdrop} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('calls.coinClose')}
        onPress={onClose}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          styles.panel,
          {
            width: panelWidth,
            paddingTop: insets.top + 12,
            paddingBottom: insets.bottom + 12,
          },
        ]}
      >
        <View style={styles.panelHeader}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="title" color="#FFFFFF">
              {t('calls.coinShopTitle')}
            </AppText>
            <AppText variant="small" color="rgba(255,255,255,0.68)">
              {t('calls.coinShopSubtitle')}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('calls.coinClose')}
            onPress={onClose}
            hitSlop={8}
            style={styles.closeButton}
          >
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </Pressable>
        </View>

        <View style={styles.balanceRow}>
          <Ionicons name="wallet-outline" size={16} color={colors.coin} />
          <AppText variant="small" color="rgba(255,255,255,0.72)">
            {t('calls.coinBalanceLabel')}
          </AppText>
          <View style={{ flex: 1 }} />
          <AppText variant="heading" color="#FFFFFF">
            {wallet ? formatNumber(wallet.totalCoins) : 'â€”'}
          </AppText>
        </View>

        {notice ? (
          <View
            style={[
              styles.notice,
              {
                backgroundColor:
                  notice.tone === 'success'
                    ? 'rgba(74,222,128,0.16)'
                    : notice.tone === 'error'
                      ? 'rgba(239,68,68,0.16)'
                      : 'rgba(255,255,255,0.12)',
              },
            ]}
          >
            <Ionicons
              name={
                notice.tone === 'success'
                  ? 'checkmark-circle'
                  : notice.tone === 'error'
                    ? 'alert-circle'
                    : 'information-circle'
              }
              size={14}
              color={
                notice.tone === 'success'
                  ? '#4ADE80'
                  : notice.tone === 'error'
                    ? '#F87171'
                    : 'rgba(255,255,255,0.86)'
              }
            />
            <AppText
              variant="small"
              color={
                notice.tone === 'success'
                  ? '#BBF7D0'
                  : notice.tone === 'error'
                    ? '#FECACA'
                    : 'rgba(255,255,255,0.86)'
              }
              style={{ flex: 1 }}
            >
              {t(notice.key)}
            </AppText>
          </View>
        ) : null}

        {packagesLoading && packages.length === 0 ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color="#FFFFFF" />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.lg }}
            showsVerticalScrollIndicator={false}
          >
            {packages.map((pkg, index) => (
              <PackageRow
                key={pkg.id}
                pkg={pkg}
                index={index}
                active={visible}
                configured={configured}
                buying={buyingId === pkg.id || play.buyingCode === pkg.code}
                displayPrice={
                  pricing.formatPrice(pkg, play.priceByCode[pkg.code] ?? null).primary
                }
                onBuy={() => void handleBuy(pkg)}
              />
            ))}
            <View style={styles.policyNote}>
              <Ionicons
                name="information-circle-outline"
                size={13}
                color="rgba(255,255,255,0.6)"
              />
              <AppText variant="small" color="rgba(255,255,255,0.6)" style={{ flex: 1 }}>
                {t('wallet.coinPolicyShort')}
              </AppText>
            </View>
            {showPriceNote ? (
              <View style={styles.policyNote}>
                <Ionicons
                  name="information-circle-outline"
                  size={13}
                  color="rgba(255,255,255,0.6)"
                />
                <AppText variant="small" color="rgba(255,255,255,0.6)" style={{ flex: 1 }}>
                  {t('wallet.displayedPriceNote', { currency: storeCurrency ?? 'USD' })}
                </AppText>
              </View>
            ) : null}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

function PackageRow({
  pkg,
  configured,
  buying,
  displayPrice,
  onBuy,
  index,
  active = true,
}: {
  pkg: CoinPackage;
  configured: boolean;
  buying: boolean;
  displayPrice: string;
  onBuy: () => void;
  index: number;
  active?: boolean;
}) {
  const { t, locale } = useI18n();
  const isAndroid = Platform.OS === 'android';
  const highlighted = pkg.highlighted;
  const title = PACKAGE_NAME_KEYS[pkg.code] ? t(PACKAGE_NAME_KEYS[pkg.code]) : pkg.name;
  const disabled = !configured || buying;
  const { enter, shine, glow, float, scale, onPressIn, onPressOut } = useCoinCardMotion({
    active,
    highlighted,
    index,
  });
  const opacity = !configured ? Animated.multiply(enter, 0.55) : enter;

  return (
    <Animated.View
      style={{
        opacity,
        transform: [
          { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
          { scale },
        ],
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('calls.coinBuy')} · ${title} · ${displayPrice}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onBuy}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[styles.rowCard, highlighted ? styles.rowCardHighlighted : null]}
      >
        <LinearGradient
          colors={
            highlighted
              ? ['rgba(231,185,75,0.30)', 'rgba(231,185,75,0.08)']
              : ['rgba(255,255,255,0.10)', 'rgba(255,255,255,0.03)']
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        {highlighted ? (
          <>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.rowGlow,
                {
                  opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
                  transform: [
                    {
                      scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.12] }),
                    },
                  ],
                },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.rowShine,
                {
                  opacity: shine.interpolate({
                    inputRange: [0, 0.12, 0.88, 1],
                    outputRange: [0, 0.45, 0.45, 0],
                  }),
                  transform: [
                    {
                      translateX: shine.interpolate({
                        inputRange: [0, 1],
                        outputRange: [-160, 400],
                      }),
                    },
                    { rotate: '16deg' },
                  ],
                },
              ]}
            />
          </>
        ) : null}

        <Animated.View
          pointerEvents="none"
          style={[
            styles.rowWatermark,
            {
              opacity: highlighted ? 0.14 : 0.08,
              transform: [
                {
                  translateY: float.interpolate({ inputRange: [0, 1], outputRange: [-3, 3] }),
                },
                {
                  rotate: float.interpolate({ inputRange: [0, 1], outputRange: ['-7deg', '7deg'] }),
                },
              ],
            },
          ]}
        >
          <Ionicons name="disc" size={64} color={highlighted ? '#FFFFFF' : colors.coin} />
        </Animated.View>

        <View style={[styles.rowEmblem, highlighted ? styles.rowEmblemHighlighted : null]}>
          <Ionicons name="disc" size={19} color={colors.coin} />
        </View>

        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <AppText
              variant="heading"
              color="#FFFFFF"
              numberOfLines={1}
              style={{ flexShrink: 1, fontSize: 15, lineHeight: 19 }}
            >
              {title}
            </AppText>
            {highlighted ? (
              <View style={styles.popularPill}>
                <Ionicons name="star" size={8} color={colors.background} />
                <AppText
                  variant="small"
                  color={colors.background}
                  style={{ fontWeight: '800', fontSize: 10, lineHeight: 13 }}
                >
                  {t('wallet.popular')}
                </AppText>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <AppText
              color="#FFFFFF"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              style={{
                flexShrink: 1,
                fontSize: 18,
                lineHeight: 22,
                fontWeight: '900',
                letterSpacing: -0.3,
              }}
            >
              {formatNumberValue(pkg.totalCoins, locale)}
            </AppText>
            <AppText variant="small" color="rgba(255,255,255,0.62)" style={{ fontWeight: '600' }}>
              {t('wallet.coinUnit')}
            </AppText>
          </View>
          {pkg.bonusCoins > 0 ? (
            <View style={styles.bonusChip}>
              <Ionicons name="sparkles" size={9} color="#F4D58A" />
              <AppText
                variant="small"
                color="#F4D58A"
                numberOfLines={1}
                style={{ fontWeight: '700', fontSize: 10.5, lineHeight: 13 }}
              >
                {t(isAndroid ? 'wallet.plusExtraCoins' : 'wallet.plusBonus', {
                  count: formatNumberValue(pkg.bonusCoins, locale),
                })}
              </AppText>
            </View>
          ) : null}
        </View>

        <View style={{ alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
          <AppText
            color="#FFFFFF"
            numberOfLines={1}
            style={{ fontSize: 14.5, lineHeight: 18, fontWeight: '800' }}
          >
            {displayPrice}
          </AppText>
          <View style={[styles.buyButton, highlighted ? styles.buyButtonHighlighted : null]}>
            {buying ? (
              <ActivityIndicator color={highlighted ? colors.background : '#FFFFFF'} />
            ) : (
              <AppText
                variant="small"
                color={highlighted ? colors.background : '#FFFFFF'}
                numberOfLines={1}
                style={{ fontWeight: '800' }}
              >
                {t('calls.coinBuy')}
              </AppText>
            )}
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
    // Hediye sepetinin (z40) Ã¼stÃ¼nde aÃ§Ä±lÄ±r: kullanÄ±cÄ± sepeti kapatmadan
    // coin yÃ¼kler, bakiye dÃ¶nÃ¼nce hediyeler aynÄ± sepette canlanÄ±r.
    zIndex: 60,
    elevation: 60,
  },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    backgroundColor: 'rgba(11,13,16,0.92)',
    borderLeftWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  policyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingTop: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  rowCardHighlighted: {
    borderColor: 'rgba(231,185,75,0.45)',
  },
  rowGlow: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(231,185,75,0.22)',
    top: -60,
    right: -30,
  },
  rowShine: {
    position: 'absolute',
    top: -30,
    bottom: -30,
    width: 56,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  rowWatermark: {
    position: 'absolute',
    right: -14,
    bottom: -20,
  },
  rowEmblem: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  rowEmblemHighlighted: {
    backgroundColor: 'rgba(231,185,75,0.22)',
    borderColor: 'rgba(231,185,75,0.4)',
  },
  popularPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.coin,
    borderRadius: radius.full,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  bonusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.full,
    backgroundColor: 'rgba(231,185,75,0.16)',
  },
  buyButton: {
    minWidth: 92,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  buyButtonHighlighted: {
    backgroundColor: colors.coin,
    borderColor: colors.coin,
  },
}));
