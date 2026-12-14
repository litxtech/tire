import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchCoinCallCharges,
  fetchCoinPackages,
  fetchCoinTransactions,
  fetchCoinWallet,
  type CoinCallCharge,
} from '@/features/coins/api';
import type { CoinPackage } from '@/features/coins/packages';
import type { CoinTransaction, CoinWallet } from '@/features/coins/types';
import {
  getCoinWalletCreditRevision,
  getCoinWalletRevision,
  getCoinWalletSnapshot,
  publishCoinWallet,
  subscribeCoinWallet,
} from '@/features/coins/walletStore';
import {
  fetchEarningsOverview,
  fetchEarningsTransactions,
  fetchExchangeRate,
  fetchFinanceNotifications,
  fetchPayoutMethods,
  fetchWithdrawals,
  markFinanceNotificationsRead,
  type FxRateInfo,
} from '@/features/earnings/api';
import { localCurrencyForCountry } from '@/features/earnings/format';
import type {
  EarningsOverview,
  EarningsTransaction,
  FinanceNotification,
  PayoutMethod,
  Withdrawal,
} from '@/features/earnings/types';
import {
  fetchPaymentConfig,
  startCoinPurchase,
  type PaymentConfig,
} from '@/features/payments/api';
import { useCoinBilling } from '@/features/payments/useCoinBilling';
import { useTheme } from '@/features/theme/ThemeProvider';
import { CoinPackagesTab } from '@/features/wallet/components/CoinPackagesTab';
import { EarnedTab } from '@/features/wallet/components/EarnedTab';
import { HistoryTab, buildHistoryItems } from '@/features/wallet/components/HistoryTab';
import { SpentTab } from '@/features/wallet/components/SpentTab';
import { TransactionDetailSheet } from '@/features/wallet/components/TransactionDetailSheet';
import { WalletOverviewTab } from '@/features/wallet/components/WalletOverviewTab';
import { WalletTabBar } from '@/features/wallet/components/WalletTabBar';
import { WithdrawTab } from '@/features/wallet/components/WithdrawTab';
import { WALLET_TABS, type WalletTab } from '@/features/wallet/ui';
import { walletVisuals } from '@/features/wallet/walletVisuals';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type PurchaseNotice = { tone: 'info' | 'success' | 'error'; message: TranslationKey };

interface WalletSnapshot {
  packages: CoinPackage[];
  wallet: CoinWallet | null;
  coinTransactions: CoinTransaction[];
  callCharges: Record<string, CoinCallCharge>;
  overview: EarningsOverview | null;
  earningsTransactions: EarningsTransaction[];
  withdrawals: Withdrawal[];
  payoutMethods: PayoutMethod[];
  notifications: FinanceNotification[];
  paymentConfig: PaymentConfig | null;
  loadedAt: number;
}

// Cüzdan açılışı önbellekten anında çizilir; veri bayatsa arkada sessizce tazelenir.
const walletCache = new Map<string, WalletSnapshot>();
const WALLET_REVALIDATE_MS = 15_000;

function parseTab(value: string | undefined): WalletTab | null {
  if (!value) return null;
  return (WALLET_TABS as readonly string[]).includes(value) ? (value as WalletTab) : null;
}

/** İki cüzdan anlık görüntüsü aynı bakiyeleri taşıyor mu. */
function walletValuesDiffer(a: CoinWallet, b: CoinWallet): boolean {
  return (
    a.totalCoins !== b.totalCoins ||
    a.purchasedCoins !== b.purchasedCoins ||
    a.bonusCoins !== b.bonusCoins ||
    a.spentCoins !== b.spentCoins
  );
}

export default function WalletScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { user, loading: authLoading } = useAuth();
  const { mode } = useTheme();
  const v = walletVisuals(mode);

  const [tab, setTab] = useState<WalletTab>(() => parseTab(params.tab) ?? 'overview');
  const cached = user ? walletCache.get(user.id) ?? null : null;
  // Satın alma sonrası paylaşılan bakiye, önbellekten farklıysa o gösterilir.
  const storedWallet = user ? getCoinWalletSnapshot(user.id) : null;
  const initialWallet =
    storedWallet && (!cached?.wallet || walletValuesDiffer(storedWallet, cached.wallet))
      ? storedWallet
      : cached?.wallet ?? null;
  const [packages, setPackages] = useState<CoinPackage[]>(cached?.packages ?? []);
  const [wallet, setWallet] = useState<CoinWallet | null>(initialWallet);
  const [coinTransactions, setCoinTransactions] = useState<CoinTransaction[]>(
    cached?.coinTransactions ?? []
  );
  const [callCharges, setCallCharges] = useState<Record<string, CoinCallCharge>>(
    cached?.callCharges ?? {}
  );
  const [overview, setOverview] = useState<EarningsOverview | null>(cached?.overview ?? null);
  const [earningsTransactions, setEarningsTransactions] = useState<EarningsTransaction[]>(
    cached?.earningsTransactions ?? []
  );
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>(cached?.withdrawals ?? []);
  const [payoutMethods, setPayoutMethods] = useState<PayoutMethod[]>(
    cached?.payoutMethods ?? []
  );
  const [notifications, setNotifications] = useState<FinanceNotification[]>(
    cached?.notifications ?? []
  );
  const [fx, setFx] = useState<{ quote: string; info: FxRateInfo } | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(
    cached?.paymentConfig ?? null
  );
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [markingRead, setMarkingRead] = useState(false);
  const [purchaseNotice, setPurchaseNotice] = useState<PurchaseNotice | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<CoinTransaction | null>(null);

  const requestRef = useRef(0);
  const loadedAtRef = useRef(cached?.loadedAt ?? 0);
  const loadedRevisionRef = useRef(getCoinWalletRevision());
  const loadedCreditRevisionRef = useRef(getCoinWalletCreditRevision());
  const scrollRef = useRef<ScrollViewInstance>(null);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'quiet') => {
      if (!user) return;
      const requestId = ++requestRef.current;
      if (mode === 'initial') setLoading(true);
      else if (mode === 'refresh') setRefreshing(true);
      if (mode !== 'quiet') setError(null);

      try {
        const [
          nextPackages,
          nextWallet,
          nextCoinTx,
          nextOverview,
          nextEarningsTx,
          nextWithdrawals,
          nextMethods,
          nextNotifications,
          nextConfig,
        ] = await Promise.all([
          fetchCoinPackages(),
          fetchCoinWallet(),
          fetchCoinTransactions(100),
          fetchEarningsOverview(),
          fetchEarningsTransactions(100),
          fetchWithdrawals(50),
          fetchPayoutMethods().catch(() => [] as PayoutMethod[]),
          fetchFinanceNotifications(10).catch(() => [] as FinanceNotification[]),
          fetchPaymentConfig().catch(() => null),
        ]);

        const nextCharges = await fetchCoinCallCharges(
          nextCoinTx.map((entry) => entry.callChargeId).filter((id): id is string => Boolean(id))
        ).catch(() => ({}) as Record<string, CoinCallCharge>);

        if (requestId !== requestRef.current) return;
        publishCoinWallet(nextWallet);
        setPackages(nextPackages);
        setWallet(nextWallet);
        setCoinTransactions(nextCoinTx);
        setCallCharges(nextCharges);
        setOverview(nextOverview);
        setEarningsTransactions(nextEarningsTx);
        setWithdrawals(nextWithdrawals);
        setPayoutMethods(nextMethods);
        setNotifications(nextNotifications);
        setPaymentConfig(nextConfig);
        loadedAtRef.current = Date.now();
        loadedRevisionRef.current = getCoinWalletRevision();
        loadedCreditRevisionRef.current = getCoinWalletCreditRevision();
      } catch (err) {
        if (requestId !== requestRef.current) return;
        // Sessiz tazeleme başarısızsa eldeki cüzdan verisi korunur.
        if (mode !== 'quiet') {
          setError(err instanceof DataError ? err.messageKey : 'wallet.loadError');
        }
      } finally {
        if (requestId === requestRef.current && mode !== 'quiet') {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [user]
  );

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  // Hesap değişince önceki hesabın cüzdanı gösterilmez; yeni hesabın önbelleği varsa anında çizilir.
  const currentUserId = user?.id ?? null;
  const [cacheUserId, setCacheUserId] = useState<string | null>(currentUserId);
  if (cacheUserId !== currentUserId) {
    const next = currentUserId ? walletCache.get(currentUserId) ?? null : null;
    setCacheUserId(currentUserId);
    setPackages(next?.packages ?? []);
    setWallet(next?.wallet ?? null);
    setCoinTransactions(next?.coinTransactions ?? []);
    setCallCharges(next?.callCharges ?? {});
    setOverview(next?.overview ?? null);
    setEarningsTransactions(next?.earningsTransactions ?? []);
    setWithdrawals(next?.withdrawals ?? []);
    setPayoutMethods(next?.payoutMethods ?? []);
    setNotifications(next?.notifications ?? []);
    setPaymentConfig(next?.paymentConfig ?? null);
    setFx(null);
    setPurchaseNotice(null);
    setSelectedEntry(null);
    setError(null);
    setLoading(!next);
    setRefreshing(false);
  }

  useEffect(() => {
    loadedAtRef.current = user ? walletCache.get(user.id)?.loadedAt ?? 0 : 0;
  }, [user]);

  // Başarılı çekimler sonraki açılışlar için önbelleğe yazılır (state tetiklemez).
  useEffect(() => {
    if (!user || !wallet) return;
    walletCache.delete(user.id);
    walletCache.set(user.id, {
      packages,
      wallet,
      coinTransactions,
      callCharges,
      overview,
      earningsTransactions,
      withdrawals,
      payoutMethods,
      notifications,
      paymentConfig,
      loadedAt: loadedAtRef.current || Date.now(),
    });
    while (walletCache.size > 4) {
      const oldest = walletCache.keys().next().value;
      if (!oldest) break;
      walletCache.delete(oldest);
    }
  }, [
    callCharges,
    coinTransactions,
    earningsTransactions,
    notifications,
    overview,
    packages,
    paymentConfig,
    payoutMethods,
    user,
    wallet,
    withdrawals,
  ]);

  // Keşifte tamamlanan satın alma defter listesini beklemeden bakiyeye yansır.
  useEffect(() => {
    if (!user) return;
    return subscribeCoinWallet((next) => {
      if (next.userId === user.id) setWallet(next);
    });
  }, [user]);

  const play = useCoinBilling({
    onCredited: () => {
      setPurchaseNotice({ tone: 'success', message: 'wallet.purchaseSuccess' });
      // Bakiye anında güncellendi; defter ve kazançlar arkada tazelenir.
      void loadRef.current('quiet');
    },
    onError: (error) => {
      if (error === 'verify') {
        setPurchaseNotice({ tone: 'error', message: 'wallet.purchaseVerifyFailed' });
      } else if (error === 'pending') {
        setPurchaseNotice({ tone: 'info', message: 'wallet.purchasePending' });
      } else if (error === 'failed') {
        setPurchaseNotice({ tone: 'error', message: 'wallet.paymentFailed' });
      }
    },
  });

  useFocusEffect(
    useCallback(() => {
      if (authLoading || !user) return;
      const cachedNow = walletCache.get(user.id) ?? null;
      const storedNow = getCoinWalletSnapshot(user.id);
      const storeIsNewer =
        getCoinWalletRevision() > loadedRevisionRef.current ||
        getCoinWalletCreditRevision() > loadedCreditRevisionRef.current ||
        Boolean(
          storedNow && (!cachedNow?.wallet || walletValuesDiffer(storedNow, cachedNow.wallet))
        );
      if (!storeIsNewer && cachedNow && Date.now() - loadedAtRef.current < WALLET_REVALIDATE_MS) {
        return;
      }
      // Önbellek varsa göstergesiz tazelenir; yoksa ilk yükleme iskeleti gösterilir.
      void loadRef.current(cachedNow ? 'quiet' : 'initial');
    }, [authLoading, user])
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [tab]);

  const fxQuote = overview ? localCurrencyForCountry(overview.countryCode) : null;

  useEffect(() => {
    if (!fxQuote || fxQuote === 'USD') return;
    let active = true;
    fetchExchangeRate(fxQuote)
      .then((info) => {
        if (active && info) setFx({ quote: fxQuote, info });
      })
      .catch(() => {
        // kur yoksa gösterilmez; tahmini değer üretilmez
      });
    return () => {
      active = false;
    };
  }, [fxQuote]);

  const fxRate = fx && fxQuote === fx.quote ? fx.info : null;

  const spentTransactions = useMemo(
    () =>
      coinTransactions.filter((entry) => entry.delta < 0),
    [coinTransactions]
  );

  const historyItems = useMemo(
    () => buildHistoryItems({ coinTransactions, earningsTransactions, withdrawals }),
    [coinTransactions, earningsTransactions, withdrawals]
  );

  const handleBuy = useCallback(
    async (pkg: CoinPackage) => {
      if (play.available) {
        setPurchaseNotice(null);
        play.buy(pkg);
        return;
      }
      if (!paymentConfig?.configured) {
        setPurchaseNotice({ tone: 'info', message: 'wallet.paymentUnavailableTitle' });
        return;
      }
      setPurchaseNotice(null);
      setBuyingId(pkg.id);
      try {
        await startCoinPurchase(pkg.id);
        setPurchaseNotice({ tone: 'info', message: 'wallet.paymentStartedBody' });
      } catch {
        setPurchaseNotice({ tone: 'error', message: 'wallet.paymentFailed' });
      } finally {
        setBuyingId(null);
      }
    },
    [paymentConfig, play]
  );

  async function handleMarkRead() {
    if (markingRead) return;
    setMarkingRead(true);
    try {
      await markFinanceNotificationsRead();
      const [nextNotifications, nextOverview] = await Promise.all([
        fetchFinanceNotifications(10),
        fetchEarningsOverview(),
      ]);
      setNotifications(nextNotifications);
      setOverview(nextOverview);
    } catch {
      // okuma işareti başarısız olursa liste olduğu gibi kalır
    } finally {
      setMarkingRead(false);
    }
  }

  function openEarning(entry: EarningsTransaction) {
    router.push(`/earnings/earning/${entry.id}`);
  }

  function openWithdrawal(withdrawal: Withdrawal) {
    router.push(`/earnings/withdrawal/${withdrawal.id}`);
  }

  if (authLoading) {
    return (
      <Screen centered>
        <ActivityIndicator color={SIGO_BRAND.primary} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen>
        <BackHeader title={t('wallet.title')} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: radius.full,
              backgroundColor: v.soft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="wallet-outline" size={30} color={SIGO_BRAND.primary} />
          </View>
          <AppText variant="heading" style={{ textAlign: 'center' }}>
            {t('wallet.signInTitle')}
          </AppText>
          <AppText
            variant="caption"
            color={v.inkSecondary}
            style={{ textAlign: 'center', maxWidth: 280 }}
          >
            {t('wallet.signInBody')}
          </AppText>
          <Button
            label={t('wallet.signIn')}
            onPress={() => router.push('/login')}
            style={{ marginTop: spacing.sm, backgroundColor: SIGO_BRAND.primary }}
          />
        </View>
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen scroll={false} style={{ flex: 1 }} edges={['top', 'bottom']}>
        <BackHeader title={t('wallet.title')} />
        <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.sm, gap: spacing.md }}>
          <View style={{ height: 150, borderRadius: radius.xl, backgroundColor: v.soft }} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {[0, 1, 2, 3].map((slot) => (
              <View
                key={slot}
                style={{ flex: 1, height: 34, borderRadius: radius.full, backgroundColor: v.soft }}
              />
            ))}
          </View>
          <View style={{ height: 68, borderRadius: radius.lg, backgroundColor: v.soft }} />
          <View style={{ height: 68, borderRadius: radius.lg, backgroundColor: v.soft }} />
          <View style={{ height: 120, borderRadius: radius.lg, backgroundColor: v.soft }} />
        </View>
      </Screen>
    );
  }

  const configured = paymentConfig?.configured === true || play.available;

  function renderTab() {
    if (!wallet || !overview) return null;

    switch (tab) {
      case 'packages':
        return (
          <CoinPackagesTab
            packages={packages}
            wallet={wallet}
            configured={configured}
            buyingId={buyingId}
            buyingCode={play.buyingCode}
            priceByCode={play.priceByCode}
            fxRate={fxRate}
            fxQuote={fxQuote}
            purchaseNotice={purchaseNotice}
            onBuy={(pkg) => void handleBuy(pkg)}
          />
        );
      case 'earned':
        return (
          <EarnedTab
            overview={overview}
            transactions={earningsTransactions}
            fxRate={fxRate}
            fxQuote={fxQuote}
            onWithdraw={() => setTab('withdraw')}
            onPressTransaction={openEarning}
          />
        );
      case 'spent':
        return (
          <SpentTab
            wallet={wallet}
            transactions={spentTransactions}
            callCharges={callCharges}
            onPressEntry={setSelectedEntry}
          />
        );
      case 'withdraw':
        return (
          <WithdrawTab
            overview={overview}
            withdrawals={withdrawals}
            payoutMethods={payoutMethods}
            onNewRequest={() => router.push('/earnings/withdraw')}
            onManageBank={() => router.push('/earnings/methods')}
            onKyc={() => router.push('/earnings/kyc')}
            onAllWithdrawals={() => router.push('/earnings/withdrawals')}
            onWithdrawalPress={openWithdrawal}
          />
        );
      case 'history':
        return (
          <HistoryTab
            items={historyItems}
            onCoinPress={setSelectedEntry}
            onEarningPress={openEarning}
            onWithdrawalPress={openWithdrawal}
          />
        );
      case 'overview':
      default:
        return (
          <WalletOverviewTab
            wallet={wallet}
            overview={overview}
            coinTransactions={coinTransactions}
            earningsTransactions={earningsTransactions}
            withdrawals={withdrawals}
            notifications={notifications}
            markingRead={markingRead}
            onMarkRead={() => void handleMarkRead()}
            onOpenTab={setTab}
            onKyc={() => router.push('/earnings/kyc')}
            onManageBank={() => router.push('/earnings/methods')}
            hasPayoutMethod={payoutMethods.length > 0}
            onCoinPress={setSelectedEntry}
            onEarningPress={openEarning}
            onWithdrawalPress={openWithdrawal}
          />
        );
    }
  }

  return (
    <Screen scroll={false} style={{ flex: 1 }} edges={['top', 'bottom']}>
      <BackHeader
        title={t('wallet.title')}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
            disabled={refreshing}
            onPress={() => void loadRef.current('refresh')}
            style={({ pressed }) => [
              {
                width: 40,
                height: 40,
                borderRadius: radius.full,
                backgroundColor: v.soft,
                alignItems: 'center',
                justifyContent: 'center',
              },
              pressed || refreshing ? { opacity: 0.6 } : null,
            ]}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color={SIGO_BRAND.primary} />
            ) : (
              <Ionicons name="refresh" size={19} color={SIGO_BRAND.primary} />
            )}
          </Pressable>
        }
      />

      <WalletTabBar active={tab} onChange={setTab} />

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadRef.current('refresh')}
            tintColor={SIGO_BRAND.primary}
            colors={[SIGO_BRAND.primary]}
          />
        }
      >
        {error ? (
          <View style={{ gap: spacing.sm }}>
            <Notice tone="error" message={t(error)} />
            {!wallet || !overview ? (
              <Button
                label={t('common.retry')}
                onPress={() => void loadRef.current('initial')}
                style={{ backgroundColor: SIGO_BRAND.primary }}
              />
            ) : null}
          </View>
        ) : null}

        {wallet && overview ? (
          renderTab()
        ) : !error ? (
          <View style={{ alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.sm }}>
            <ActivityIndicator color={SIGO_BRAND.primary} />
          </View>
        ) : null}
      </ScrollView>

      <TransactionDetailSheet
        entry={selectedEntry}
        charge={
          selectedEntry?.callChargeId ? callCharges[selectedEntry.callChargeId] ?? null : null
        }
        onClose={() => setSelectedEntry(null)}
      />
    </Screen>
  );
}
