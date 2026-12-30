import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { fetchCoinPackages } from '@/features/coins/api';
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
  purchaseVersion: number;
  /**
   * Aktif 1:1 görüşmenin kimliği. Yalnızca kullanıcı görüşme sırasında paket
   * satın alırken gönderilir; sunucu bu paketi görüşmenin karşı tarafına
   * (satışı yaptıran tarafa) atfeder. Yayın (live) odasından gelinirse boştur.
   */
  callId?: string | null;
  /**
   * Mağaza ödeme sayfası (Google Play / App Store satın alma sayfası)
   * açılmadan hemen önce çağrılır. Görüşme ve yayın sahneleri bu anda kamera
   * duraklatmasını askıya alır: ödeme sayfası uygulamayı kısa süre duraklatır
   * ve duraklatma kamera kapatılırsa satın alma sırasında görüntü kaybolur.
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
    if (lastPurchaseVersion.current !== purchaseVersion) {
      lastPurchaseVersion.current = purchaseVersion;
      setTimeout(() => setNotice({ tone: 'success', key: 'calls.coinSuccess' }), 0);
      void onWalletRefresh();
    }
  }, [purchaseVersion, visible, onWalletRefresh]);

  // Mağaza hataları yeni olay kimliğiyle gelir; eski hata yeniden gösterilmez.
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
      // Paketler yüklenemezse kullanıcıya bilgi verilir.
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
      if (play.available) {
        // Görüşme içi mağaza satın alımı: mağaza isteği asenkrondur, görüşme
        // kimliği doğrulama tamamlanana kadar bekletilen ref üzerinden iletilir.
        // Ödeme sayfası uygulamayı duraklatacağı için kamera askısı burada
        // başlatılır (bkz. CallStage/LiveStage AppState dinleyicileri).
        onPurchaseStart?.();
        play.buy(pkg, callId ? { callId } : undefined);
        return;
      }
      if (!paymentConfig?.configured) {
        setNotice({ tone: 'info', key: 'calls.coinUnavailable' });
        return;
      }
      setBuyingId(pkg.id);
      // Görüşme sırasında coini biten kullanıcı bu yüzeydeydi: sipariş
      // açılıyor ama ödeme sayfası hiç açılmıyordu. Ortak akış bağlandı.
      try {
        await startCardCheckout(
          pkg,
          {
            surface: 'call_shop',
            provider: paymentConfig.provider ?? null,
            callId: callId ?? null,
          },
          {
            onNotice: (next) => setNotice({ tone: next.tone, key: next.message }),
            onPaid: () => void onWalletRefresh(),
          }
        );
      } finally {
        setBuyingId(null);
      }
    },
    [callId, onPurchaseStart, onWalletRefresh, paymentConfig, play]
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

  // Sabit genişlik yerine ekrana orantılı: dar telefonlarda taşmaz, geniş
  // ekranlarda 360dp üzerinde durur, kenarda her zaman video şeridi kalır.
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
            {wallet ? formatNumber(wallet.totalCoins) : '—'}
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
            {packages.map((pkg) => (
              <PackageRow
                key={pkg.id}
                pkg={pkg}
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
}: {
  pkg: CoinPackage;
  configured: boolean;
  buying: boolean;
  displayPrice: string;
  onBuy: () => void;
}) {
  const { t, locale } = useI18n();
  const highlighted = pkg.highlighted;
  const title = PACKAGE_NAME_KEYS[pkg.code] ? t(PACKAGE_NAME_KEYS[pkg.code]) : pkg.name;

  return (
    <View
      style={[
        styles.row,
        highlighted ? styles.rowHighlighted : null,
        !configured ? { opacity: 0.55 } : null,
      ]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AppText variant="heading" color="#FFFFFF">
            {title}
          </AppText>
          {highlighted ? (
            <View style={styles.popularPill}>
              <AppText variant="small" color={colors.background}>
                {t('wallet.popular')}
              </AppText>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="ellipse" size={10} color={colors.coin} />
          <AppText variant="body" color="#FFFFFF" style={{ fontWeight: '600' }}>
            {formatNumberValue(pkg.totalCoins, locale)}
          </AppText>
          <AppText variant="small" color="rgba(255,255,255,0.6)">
            {t('wallet.coinUnit')}
          </AppText>
          {pkg.bonusCoins > 0 ? (
            <AppText variant="small" color="#F4D58A">
              {t('wallet.plusBonus', { count: formatNumberValue(pkg.bonusCoins, locale) })}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <AppText variant="body" color="#FFFFFF" style={{ fontWeight: '700' }}>
          {displayPrice}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('calls.coinBuy')} · ${title}`}
          onPress={onBuy}
          disabled={!configured || buying}
          style={({ pressed }) => [
            styles.buyButton,
            highlighted ? styles.buyButtonHighlighted : null,
            pressed ? { opacity: 0.78 } : null,
            !configured || buying ? { opacity: 0.55 } : null,
          ]}
        >
          {buying ? (
            <ActivityIndicator color={highlighted ? colors.background : '#FFFFFF'} />
          ) : (
            <AppText
              variant="small"
              color={highlighted ? colors.background : '#FFFFFF'}
              style={{ fontWeight: '700' }}
            >
              {t('calls.coinBuy')}
            </AppText>
          )}
        </Pressable>
      </View>
    </View>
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
    // Hediye sepetinin (z40) üstünde açılır: kullanıcı sepeti kapatmadan
    // coin yükler, bakiye dönünce hediyeler aynı sepette canlanır.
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  rowHighlighted: {
    backgroundColor: 'rgba(231,185,75,0.12)',
    borderColor: 'rgba(231,185,75,0.4)',
  },
  popularPill: {
    backgroundColor: colors.coin,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
  },
  buyButton: {
    minWidth: 104,
    paddingHorizontal: spacing.md,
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
