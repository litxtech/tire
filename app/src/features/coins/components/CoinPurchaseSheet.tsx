import { Ionicons } from '@expo/vector-icons';
import { memo, useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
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
import { fetchCoinPackages, fetchCoinWallet } from '@/features/coins/api';
import { formatUsdMinor, type CoinPackage } from '@/features/coins/packages';
import type { CoinWallet } from '@/features/coins/types';
import { publishCoinWallet } from '@/features/coins/walletStore';
import { fetchPaymentConfig, startCoinPurchase, type PaymentConfig } from '@/features/payments/api';
import { useCoinBilling, type CoinPriceInfo } from '@/features/payments/useCoinBilling';
import { PACKAGE_NAME_KEYS } from '@/features/wallet/ui';
import { DataError } from '@/services/dataErrors';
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
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const [packages, setPackages] = useState<CoinPackage[]>(() => catalogCache?.packages ?? []);
  const [loading, setLoading] = useState(!catalogCache);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(
    () => catalogCache?.config ?? null
  );
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<PurchaseNotice | null>(null);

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

  const handleBuy = useCallback(
    async (pkg: CoinPackage) => {
      setNotice(null);
      if (play.available) {
        play.buy(pkg);
        return;
      }
      if (!paymentConfig?.configured) {
        setNotice({ tone: 'info', message: 'wallet.paymentUnavailableTitle' });
        return;
      }
      setBuyingId(pkg.id);
      try {
        await startCoinPurchase(pkg.id);
        setNotice({ tone: 'info', message: 'wallet.paymentStartedBody' });
      } catch (error) {
        setNotice({
          tone: 'error',
          message: error instanceof DataError ? error.messageKey : 'wallet.paymentFailed',
        });
      } finally {
        setBuyingId(null);
      }
    },
    [paymentConfig, play]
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
          {!configured && !loading ? (
            <Notice
              tone="info"
              message={`${t('wallet.paymentUnavailableTitle')} ${t('wallet.paymentUnavailableBody')}`}
            />
          ) : null}

          {loading ? (
            <View style={styles.skeletonGrid}>
              {[0, 1, 2, 3].map((key) => (
                <View key={key} style={styles.skeletonCard} />
              ))}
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
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {packages.map((pkg) => (
                  <PackageCard
                    key={pkg.id}
                    pkg={pkg}
                    configured={configured}
                    buying={buyingId === pkg.id || play.buyingCode === pkg.code}
                    playPrice={play.priceByCode[pkg.code] ?? null}
                    onBuy={() => void handleBuy(pkg)}
                  />
                ))}
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

function PackageCard({
  pkg,
  configured,
  buying,
  playPrice,
  onBuy,
}: {
  pkg: CoinPackage;
  configured: boolean;
  buying: boolean;
  playPrice: CoinPriceInfo | null;
  onBuy: () => void;
}) {
  const { t, locale } = useI18n();
  const highlighted = pkg.highlighted;
  const title = PACKAGE_NAME_KEYS[pkg.code] ? t(PACKAGE_NAME_KEYS[pkg.code]) : pkg.name;
  const titleColor = highlighted ? colors.onPrimary : colors.text;
  const secondaryColor = highlighted ? 'rgba(255,255,255,0.78)' : colors.textSecondary;

  return (
    <View style={[styles.card, highlighted ? styles.cardHighlighted : null]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <AppText
          variant="heading"
          color={titleColor}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={{ flex: 1, fontSize: 15 }}
        >
          {title}
        </AppText>
        {highlighted ? (
          <View style={styles.popularPill}>
            <AppText variant="small" color={colors.onPrimary} style={{ fontWeight: '700' }}>
              {t('wallet.popular')}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Ionicons
          name="disc"
          size={13}
          color={highlighted ? colors.onPrimary : colors.coin}
        />
        <AppText
          variant="title"
          color={titleColor}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={{ flexShrink: 1, fontSize: 19 }}
        >
          {formatNumberValue(pkg.totalCoins, locale)}
        </AppText>
        <AppText variant="small" color={secondaryColor}>
          {t('wallet.coinUnit')}
        </AppText>
      </View>

      <AppText variant="small" color={secondaryColor} numberOfLines={1}>
        {t('wallet.baseCoins', { count: formatNumberValue(pkg.baseCoins, locale) })}
        {pkg.bonusCoins > 0
          ? ` · ${t('wallet.plusBonus', { count: formatNumberValue(pkg.bonusCoins, locale) })}`
          : ` · ${t('wallet.noBonus')}`}
      </AppText>

      <View style={{ flex: 1 }} />

      <AppText variant="heading" color={titleColor} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {playPrice ? playPrice.displayPrice : formatUsdMinor(pkg.priceMinor, locale)}
      </AppText>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('wallet.buy')} · ${title}`}
        accessibilityState={{ disabled: !configured || buying }}
        onPress={configured && !buying ? onBuy : undefined}
        style={({ pressed }) => [
          styles.buyButton,
          highlighted ? styles.buyButtonHighlighted : styles.buyButtonDefault,
          pressed ? { opacity: 0.82 } : null,
          !configured ? { opacity: 0.5 } : null,
        ]}
      >
        {buying ? (
          <ActivityIndicator
            size="small"
            color={highlighted ? colors.accent : colors.onPrimary}
          />
        ) : (
          <AppText
            variant="small"
            color={highlighted ? colors.accent : colors.onPrimary}
            style={{ fontWeight: '700' }}
          >
            {t('wallet.buy')}
          </AppText>
        )}
      </Pressable>
      {!configured ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="lock-closed" size={10} color={secondaryColor} />
          <AppText variant="small" color={secondaryColor} numberOfLines={1}>
            {t('wallet.paymentPending')}
          </AppText>
        </View>
      ) : null}
    </View>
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
  skeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  skeletonCard: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 158,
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
  card: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 158,
    gap: 6,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardHighlighted: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  popularPill: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
  },
  buyButton: {
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyButtonDefault: {
    backgroundColor: colors.accent,
  },
  buyButtonHighlighted: {
    backgroundColor: colors.onPrimary,
  },
}));
