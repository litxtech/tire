import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { trackAction } from '@/features/activity/tracker';
import {
  getCampaignAttributionCode,
  hydrateCampaignAttribution,
} from '@/features/campaigns/campaignAttribution';
import { fetchCoinPackages, fetchCoinWallet } from '@/features/coins/api';
import { CoinHeroPackage } from '@/features/coins/components/CoinHeroPackage';
import {
  CoinPackageCard,
  type CoinPackageCardPalette,
} from '@/features/coins/components/CoinPackageCard';
import { coinValuePercentByCode } from '@/features/coins/packageValue';
import type { CoinPackage } from '@/features/coins/packages';
import type { CoinWallet } from '@/features/coins/types';
import {
  hasStorePrice,
  storeCatalogLoaded,
  useCoinPackagePricing,
} from '@/features/coins/useCoinPackagePricing';
import { publishCoinWallet } from '@/features/coins/walletStore';
import { fetchPaymentConfig, type PaymentConfig } from '@/features/payments/api';
import { startCardCheckout } from '@/features/payments/checkoutFlow';
import { useCoinBilling } from '@/features/payments/useCoinBilling';
import {
  canOfferWebCoinStore,
  getIosStorefrontCode,
  WEB_COIN_STORE_URL,
} from '@/features/payments/webStore';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useFeature } from '@/features/featureControls';
import { useSupportChannels } from '@/features/support/SupportChannelsProvider';
import { openSupportLink } from '@/features/support/telegram';
import { walletVisuals } from '@/features/wallet/walletVisuals';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';

type NoticeTone = 'info' | 'success' | 'error';

interface PurchaseNotice {
  tone: NoticeTone;
  message: TranslationKey;
}

interface CoinPurchaseSheetProps {
  visible: boolean;
  onClose: () => void;
  wallet: CoinWallet | null;
  /** Satın alma sonrası güncel cüzdanı başlıktaki bakiyeye yansıtır. */
  onWalletChange: (wallet: CoinWallet) => void;
}

/** Paket kataloğu oturum boyunca saklanır; sayfa her açılışta beklemez. */
const CATALOG_TTL_MS = 5 * 60_000;
let catalogCache: { packages: CoinPackage[]; config: PaymentConfig | null; at: number } | null =
  null;

/**
 * Keşfet/Liste başlığındaki coin düğmesinden açılan satın alma sayfası.
 * Paketler sunucudan okunur; Android'de Google Play Billing, diğer
 * platformlarda ödeme sağlayıcısının checkout akışı kullanılır. Coinler
 * yalnızca sunucu doğrulamasından sonra eklenir.
 */
export const CoinPurchaseSheet = memo(function CoinPurchaseSheet(props: CoinPurchaseSheetProps) {
  // İçerik ekranla birlikte hazır tutulur: düğmeye dokunulduğunda sayfa
  // yeniden kurulmaz, paketler/fiyatlar önceden yüklü olduğu için anında açılır.
  return <SheetContent {...props} />;
});

function SheetContent({
  visible,
  onClose,
  wallet,
  onWalletChange,
}: CoinPurchaseSheetProps) {
  const { t, locale } = useI18n();
  const { mode } = useTheme();
  const telegramOn = useFeature('support.telegram');
  const { telegramUrl } = useSupportChannels();
  const pricing = useCoinPackagePricing();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const [packages, setPackages] = useState<CoinPackage[]>(() => catalogCache?.packages ?? []);
  const [loading, setLoading] = useState(!catalogCache);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(
    () => catalogCache?.config ?? null
  );
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<PurchaseNotice | null>(null);
  const [storefront, setStorefront] = useState<string | null>(null);
  const router = useRouter();

  // Ödeme hatası = en yüksek 1★ riski. Kullanıcıyı mağazaya değil destek
  // ekranına yönlendiriyoruz; sheet kapanır, sonra yönlendirme yapılır ki
  // modalın üstünde yarıda kalan bir geçiş olmasın.
  const openPurchaseHelp = useCallback(() => {
    trackAction('coins.support_cta', { notice: notice?.message ?? 'error' });
    onClose();
    setTimeout(() => router.push('/help'), 250);
  }, [notice?.message, onClose, router]);

  // Paket kartları aktif temanın vurgu rengini kullanır; kart zemini cüzdan
  // görsel dilinden gelir (açık temalarda beyaz, koyu temada koyu).
  const palette: CoinPackageCardPalette = {
    card: walletVisuals(mode).card,
    border: colors.border,
    ink: colors.text,
    inkSecondary: colors.textSecondary,
    muted: colors.muted,
    accent: colors.accent,
    accentDeep: mode === 'pink' ? '#C40067' : mode === 'dark' ? '#0063AE' : '#3832B4',
    onAccent: colors.onPrimary,
    coin: colors.coin,
    coinSoft: colors.coinSoft,
    bonusBg: colors.successSoft,
    bonusText: colors.success,
    shadow: colors.accent,
  };

  const refreshWallet = useCallback(async () => {
    try {
      const next = await fetchCoinWallet();
      publishCoinWallet(next);
      onWalletChange(next);
    } catch {
      // Bakiye tazelenemezse başlıktaki son değer korunur.
    }
  }, [onWalletChange]);

  const play = useCoinBilling({
    onCredited: () => {
      // Bakiye sunucu yanıtıyla anında güncellendi; bildirim beklemeden görünür.
      setNotice({ tone: 'success', message: 'wallet.purchaseSuccess' });
      void refreshWallet();
    },
    onError: (error) => {
      // Huninin düşen adımı: iptal mi, doğrulama hatası mı, mağaza mı kapalı.
      trackAction('checkout_failed', {
        reason: error,
        channel: Platform.OS === 'ios' || Platform.OS === 'android' ? 'store' : 'web',
        surface: 'discover_sheet',
      });
      if (error === 'verify') {
        setNotice({ tone: 'error', message: 'wallet.purchaseVerifyFailed' });
      } else if (error === 'pending') {
        setNotice({ tone: 'info', message: 'wallet.purchasePending' });
      } else if (error === 'failed') {
        setNotice({ tone: 'error', message: 'wallet.paymentFailed' });
      }
    },
  });

  // Önceden yüklenmiş katalogla açılır; bakiye ve bayat katalog arkada tazelenir.
  useEffect(() => {
    let active = true;
    void refreshWallet();
    const cached = catalogCache;
    if (cached && Date.now() - cached.at < CATALOG_TTL_MS) return;
    Promise.all([fetchCoinPackages(), fetchPaymentConfig().catch(() => null)])
      .then(([nextPackages, nextConfig]) => {
        if (!active) return;
        catalogCache = { packages: nextPackages, config: nextConfig, at: Date.now() };
        setPackages(nextPackages);
        setPaymentConfig(nextConfig);
      })
      .catch(() => {
        // Paketler yüklenemezse önbellek veya boş durum gösterilir.
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshWallet]);

  useEffect(() => {
    if (!visible) return;
    void hydrateCampaignAttribution();
    // Önceki oturumdan kalan bildirim yeni açılışta gösterilmez.
    const clear = setTimeout(() => setNotice(null), 0);
    void refreshWallet();
    // İlk yükleme sürüyorsa ikinci bir katalog isteği açılmaz.
    if (!loading) {
      const cached = catalogCache;
      if (!cached || Date.now() - cached.at >= CATALOG_TTL_MS) {
        Promise.all([fetchCoinPackages(), fetchPaymentConfig().catch(() => null)])
          .then(([nextPackages, nextConfig]) => {
            catalogCache = { packages: nextPackages, config: nextConfig, at: Date.now() };
            setPackages(nextPackages);
            setPaymentConfig(nextConfig);
          })
          .catch(() => {
            // Paketler tazelenemezse önbellekteki liste gösterilir.
          })
          .finally(() => setLoading(false));
      }
    }
    return () => clearTimeout(clear);
  }, [visible, refreshWallet, loading]);

  const configured = paymentConfig?.configured === true || play.available;
  // Mağaza kataloğu geldiği halde fiyatı olmayan SKU satışta değildir; kart
  // basılınca "Ödeme başlatılamadı" yerine kilitli görünür.
  const storeCatalogReady = storeCatalogLoaded(play.priceByCode);
  const isOnSale = (pkg: CoinPackage) =>
    !storeCatalogReady || hasStorePrice(play.priceByCode, pkg.code);
  const storeCurrency =
    Object.values(play.priceByCode)
      .map((entry) => entry.currency?.trim().toUpperCase())
      .find((currency) => Boolean(currency)) ?? null;
  const showPriceNote =
    (pricing.displayCurrency !== 'USD' && Boolean(pricing.fxRate)) ||
    (Boolean(storeCurrency) && storeCurrency !== pricing.displayCurrency);

  // Vitrin düzeni: öne çıkan paket tam genişlikte hero, kalanlar ızgara.
  // Hero seçimi DB'deki `highlighted` bayrağından geldiği için hangi paketin
  // öne çıkacağı build gerektirmeden değiştirilebilir.
  const valueByCode = useMemo(
    () => coinValuePercentByCode(packages, { android: Platform.OS === 'android' }),
    [packages]
  );
  // Vitrin, mağazada gerçekten satılabilen paketlerden seçilir; fiyatı olmayan
  // SKU hero olurca ekranın en görünür yeri kilitli kalır.
  const hero =
    packages.find((pkg) => pkg.highlighted && isOnSale(pkg)) ??
    packages.find((pkg) => isOnSale(pkg)) ??
    packages[0] ??
    null;
  const gridPackages = hero ? packages.filter((pkg) => pkg.id !== hero.id) : packages;

  useEffect(() => {
    if (!visible || Platform.OS !== 'ios') return;
    let active = true;
    void getIosStorefrontCode().then((code) => {
      if (active) setStorefront(code);
    });
    return () => {
      active = false;
    };
  }, [visible]);

  const webStoreAvailable = canOfferWebCoinStore({
    platform: Platform.OS,
    storefrontCountryCode: storefront,
    webCheckoutConfigured: paymentConfig?.configured === true,
  });

  const handleOpenWebStore = useCallback(async () => {
    setNotice(null);
    trackAction('web_store_opened', { platform: Platform.OS });
    try {
      await Linking.openURL(WEB_COIN_STORE_URL);
      setNotice({ tone: 'info', message: 'wallet.paymentStartedBody' });
    } catch {
      setNotice({ tone: 'error', message: 'wallet.paymentFailed' });
      trackAction('web_store_failed', { platform: Platform.OS });
    }
  }, []);

  const handleBuy = useCallback(
    async (pkg: CoinPackage) => {
      setNotice(null);
      const campaignCode = getCampaignAttributionCode();
      if (play.available) {
        // Mağaza yolu da huniye yazılır: hangi paketin tıklandığı, satın alma
        // tamamlanmadığında nerede düşüldüğünü görmek için tek kaynak.
        trackAction('purchase_tapped', {
          packageCode: pkg.code,
          coins: pkg.totalCoins,
          channel: 'store',
          provider: Platform.OS === 'ios' ? 'apple' : 'google',
          surface: 'discover_sheet',
        });
        play.buy(pkg, campaignCode ? { campaignCode } : undefined);
        return;
      }
      if (!paymentConfig?.configured) {
        setNotice({ tone: 'info', message: 'wallet.paymentUnavailableTitle' });
        trackAction('checkout_unavailable', {
          packageCode: pkg.code,
          coins: pkg.totalCoins,
          channel: 'web',
          reason: 'not_configured',
        });
        return;
      }
      setBuyingId(pkg.id);
      // Sipariş + sağlayıcı sayfası + durum kuyruğu ortak akışta: bağlantıyı
      // açmayan yüzey kullanıcıya "ödeme başladı" deyip hiçbir şey olmuyordu.
      try {
        await startCardCheckout(
          pkg,
          {
            surface: 'discover_sheet',
            provider: paymentConfig.provider ?? null,
            ...(campaignCode ? { campaignCode } : {}),
          },
          { onNotice: setNotice, onPaid: () => void refreshWallet() }
        );
      } finally {
        setBuyingId(null);
      }
    },
    [paymentConfig, play, refreshWallet]
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          style={{ flex: 1 }}
        />
        <View
          style={[
            styles.sheet,
            {
              maxHeight: height * 0.9,
              paddingBottom: Math.max(insets.bottom, spacing.md),
            },
          ]}
        >
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Ionicons name="disc" size={20} color={colors.coin} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="title">{t('discover.coinSheetTitle')}</AppText>
              <AppText variant="small" color={colors.textSecondary}>
                {t('discover.coinSheetSubtitle')}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={8}
              onPress={onClose}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={18} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.balanceRow}>
            <Ionicons name="wallet-outline" size={16} color={colors.coin} />
            <AppText variant="small" color={colors.textSecondary}>
              {t('wallet.totalBalance')}
            </AppText>
            <View style={{ flex: 1 }} />
            <AppText variant="heading">
              {wallet ? formatNumberValue(wallet.totalCoins, locale) : '—'}
            </AppText>
            {wallet ? (
              <AppText variant="small" color={colors.muted}>
                {t('wallet.coinUnit')}
              </AppText>
            ) : null}
          </View>

          {notice ? <Notice tone={notice.tone} message={t(notice.message)} /> : null}
          {notice?.tone === 'error' ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t('wallet.purchaseHelpCta')}
              hitSlop={8}
              onPress={openPurchaseHelp}
              style={({ pressed }) => [styles.supportLink, pressed ? { opacity: 0.65 } : null]}
            >
              <Ionicons name="chatbubbles-outline" size={12} color={colors.accent} />
              <AppText variant="small" color={colors.textSecondary} style={styles.supportText}>
                {t('wallet.purchaseHelpCta')}{' '}
                <AppText variant="small" color={colors.accent} style={styles.supportLinkLabel}>
                  {t('settings.help')}
                </AppText>
              </AppText>
            </Pressable>
          ) : null}
          {!configured && !loading ? (
            <Notice
              tone="info"
              message={`${t('wallet.paymentUnavailableTitle')} ${t('wallet.paymentUnavailableBody')}`}
            />
          ) : null}

          {loading ? (
            <View style={styles.skeletonWrap}>
              <View style={styles.skeletonHero} />
              <View style={styles.skeletonGrid}>
                {[0, 1, 2, 3].map((key) => (
                  <View key={key} style={styles.skeletonCard} />
                ))}
              </View>
            </View>
          ) : packages.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="disc-outline" size={24} color={colors.muted} />
              <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                {t('wallet.noPackages')}
              </AppText>
            </View>
          ) : (
            <ScrollView
              style={{ flexShrink: 1 }}
              contentContainerStyle={{ paddingBottom: spacing.sm }}
              showsVerticalScrollIndicator={false}
            >
              {hero ? (
                <CoinHeroPackage
                  pkg={hero}
                  configured={configured}
                  unavailable={!isOnSale(hero)}
                  buying={buyingId === hero.id || play.buyingCode === hero.code}
                  displayPrice={
                    pricing.formatPrice(hero, play.priceByCode[hero.code] ?? null).primary
                  }
                  onBuy={() => void handleBuy(hero)}
                  palette={palette}
                  valuePercent={valueByCode[hero.code] ?? null}
                  mode={mode}
                  active={visible}
                />
              ) : null}

              {gridPackages.length > 0 ? (
                <>
                  <AppText variant="small" color={colors.textSecondary} style={styles.gridTitle}>
                    {t('wallet.otherPackages')}
                  </AppText>
                  <View style={styles.grid}>
                    {gridPackages.map((pkg, index) => (
                      <CoinPackageCard
                        key={pkg.id}
                        pkg={pkg}
                        index={index + 1}
                        active={visible}
                        configured={configured}
                        unavailable={!isOnSale(pkg)}
                        buying={buyingId === pkg.id || play.buyingCode === pkg.code}
                        displayPrice={
                          pricing.formatPrice(pkg, play.priceByCode[pkg.code] ?? null).primary
                        }
                        onBuy={() => void handleBuy(pkg)}
                        palette={palette}
                        valuePercent={valueByCode[pkg.code] ?? null}
                      />
                    ))}
                  </View>
                </>
              ) : null}
              {showPriceNote ? (
                <AppText variant="small" color={colors.muted} style={{ marginTop: spacing.sm }}>
                  {t('wallet.displayedPriceNote', { currency: storeCurrency ?? 'USD' })}
                </AppText>
              ) : null}
              {webStoreAvailable ? (
                <View style={styles.webStoreBox}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="small" style={{ fontWeight: '700' }}>
                      {t('wallet.webStoreTitle')}
                    </AppText>
                    <AppText variant="small" color={colors.textSecondary}>
                      {t('wallet.webStoreBody')}
                    </AppText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('wallet.webStoreCta')}
                    onPress={() => void handleOpenWebStore()}
                    style={({ pressed }) => [
                      styles.webStoreButton,
                      pressed ? { opacity: 0.82 } : null,
                    ]}
                  >
                    <Ionicons name="open-outline" size={14} color={colors.accent} />
                    <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
                      {t('wallet.webStoreCta')}
                    </AppText>
                  </Pressable>
                </View>
              ) : null}
            </ScrollView>
          )}

          {telegramOn ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${t('wallet.coinSupportPrompt')} ${t('support.telegramTitle')}`}
              hitSlop={8}
              onPress={() => openSupportLink(telegramUrl)}
              style={({ pressed }) => [styles.supportLink, pressed ? { opacity: 0.65 } : null]}
            >
              <Ionicons name="paper-plane-outline" size={12} color="#229ED9" />
              <AppText variant="small" color={colors.textSecondary} style={styles.supportText}>
                {t('wallet.coinSupportPrompt')}{' '}
                <AppText variant="small" color={colors.accent} style={styles.supportLinkLabel}>
                  {t('support.telegramTitle')}
                </AppText>
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(8,10,20,0.5)',
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.borderStrong,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.coinSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface,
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
    backgroundColor: colors.surface,
  },
  skeletonWrap: {
    gap: spacing.sm,
  },
  skeletonHero: {
    height: 178,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  gridTitle: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  skeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  skeletonCard: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 164,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyBox: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  webStoreBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: spacing.sm,
  },
  webStoreButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  supportLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 2,
  },
  supportText: {
    flexShrink: 1,
    textAlign: 'center',
  },
  supportLinkLabel: {
    fontWeight: '700',
  },
}));
