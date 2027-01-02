import { Ionicons } from '@expo/vector-icons';
import { useFeature, useFeatureControls } from '@/features/featureControls';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Platform,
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
  getCampaignAttributionCode,
  hydrateCampaignAttribution,
} from '@/features/campaigns/campaignAttribution';
import { trackAction } from '@/features/activity/tracker';
import {
  fetchCoinCallCharges,
  fetchCoinPackages,
  fetchCoinTransactions,
  fetchCoinWallet,
  type CoinCallCharge,
} from '@/features/coins/api';
import type { CoinPackage } from '@/features/coins/packages';
import { useCoinPackagePricing } from '@/features/coins/useCoinPackagePricing';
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
  fetchFinanceNotifications,
  fetchPayoutMethods,
  fetchWithdrawals,
  markFinanceNotificationsRead,
} from '@/features/earnings/api';
import type {
  EarningsOverview,
  EarningsTransaction,
  FinanceNotification,
  PayoutMethod,
  Withdrawal,
} from '@/features/earnings/types';
import { publishEarningsSummary } from '@/features/earnings/summaryStore';
import { fetchPaymentConfig, type PaymentConfig } from '@/features/payments/api';
import { fetchPublicProfilesByIds } from '@/features/profile/api';
import type { PublicProfile } from '@/features/profile/types';
import {
  pollCheckoutStatus,
  startCardCheckout,
  type CheckoutNotice,
} from '@/features/payments/checkoutFlow';
import { useCoinBilling } from '@/features/payments/useCoinBilling';
import { InfoRequestBanner } from '@/features/infoRequests/InfoRequestBanner';
import { ModuleNotes } from '@/features/liveContent/ModuleNotes';
import { useTheme } from '@/features/theme/ThemeProvider';
import {
  fetchMySentGifts,
  fetchMyWalletDocuments,
  type SentGift,
  type WalletDocument,
} from '@/features/wallet/api';
import { CoinPackagesTab } from '@/features/wallet/components/CoinPackagesTab';
import { DocumentsTab } from '@/features/wallet/components/DocumentsTab';
import { EarnedTab } from '@/features/wallet/components/EarnedTab';
import { HistoryTab, buildHistoryItems } from '@/features/wallet/components/HistoryTab';
import { SpentTab } from '@/features/wallet/components/SpentTab';
import { TransactionDetailSheet } from '@/features/wallet/components/TransactionDetailSheet';
import { WalletHomeTab } from '@/features/wallet/components/WalletHomeTab';
import { WalletTabBar } from '@/features/wallet/components/WalletTabBar';
import { WithdrawTab } from '@/features/wallet/components/WithdrawTab';
import { fetchEarningContexts, type EarningContextMap } from '@/features/wallet/earningsContext';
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
  earningContexts: EarningContextMap;
  myProfile: PublicProfile | null;
  withdrawals: Withdrawal[];
  payoutMethods: PayoutMethod[];
  notifications: FinanceNotification[];
  paymentConfig: PaymentConfig | null;
  documents: WalletDocument[];
  sentGifts: SentGift[];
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
  const screenOn = useFeature('wallet.screen');
  const { isEnabled, disabled } = useFeatureControls();
  const params = useLocalSearchParams<{ tab?: string; need?: string; doc?: string }>();
  const { user, loading: authLoading } = useAuth();
  const { mode } = useTheme();
  const v = walletVisuals(mode);

  const [tab, setTab] = useState<WalletTab>(() => parseTab(params.tab) ?? 'overview');

  // Diğer ekranlardan "bu işlem N coin" bilgisiyle gelindiğinde pakete açık
  // bir yönlendirme gösterilir; bakiye yetiyorsa uyarı hiç görünmez.
  const needCoins = (() => {
    const raw = Number.parseInt(String(params.need ?? ''), 10);
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  })();

  useEffect(() => {
    if (isEnabled(`wallet.tab_${tab}`)) return;
    const first = WALLET_TABS.find((entry) => isEnabled(`wallet.tab_${entry}`));
    if (first && first !== tab) setTab(first);
  }, [tab, isEnabled, disabled]);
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
  const [earningContexts, setEarningContexts] = useState<EarningContextMap>(
    cached?.earningContexts ?? {}
  );
  const [myProfile, setMyProfile] = useState<PublicProfile | null>(cached?.myProfile ?? null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>(cached?.withdrawals ?? []);
  const [payoutMethods, setPayoutMethods] = useState<PayoutMethod[]>(
    cached?.payoutMethods ?? []
  );
  const [notifications, setNotifications] = useState<FinanceNotification[]>(
    cached?.notifications ?? []
  );
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(
    cached?.paymentConfig ?? null
  );
  const [documents, setDocuments] = useState<WalletDocument[]>(cached?.documents ?? []);
  const [sentGifts, setSentGifts] = useState<SentGift[]>(cached?.sentGifts ?? []);
  const [docFocusId, setDocFocusId] = useState<string | null>(() =>
    typeof params.doc === 'string' && params.doc ? params.doc : null
  );
  const [loading, setLoading] = useState(!cached);
  const [packagesReady, setPackagesReady] = useState(Boolean(cached));
  const [ledgerReady, setLedgerReady] = useState(Boolean(cached));
  const [earningsReady, setEarningsReady] = useState(Boolean(cached));
  const [documentsReady, setDocumentsReady] = useState(Boolean(cached));
  const [documentsFetching, setDocumentsFetching] = useState(false);
  const [documentsError, setDocumentsError] = useState<TranslationKey | null>(null);
  const [sentGiftsReady, setSentGiftsReady] = useState(Boolean(cached));
  const [sentGiftsError, setSentGiftsError] = useState<TranslationKey | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [markingRead, setMarkingRead] = useState(false);
  const [purchaseNotice, setPurchaseNotice] = useState<PurchaseNotice | null>(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const checkout = params.get('checkout');
    if (checkout === 'cancelled') return { tone: 'error', message: 'wallet.paymentFailed' };
    if (checkout === 'success') return { tone: 'info', message: 'wallet.paymentStartedBody' };
    return null;
  });
  const [selectedEntry, setSelectedEntry] = useState<CoinTransaction | null>(null);

  const requestRef = useRef(0);
  // Aynı kazanç satırları için bağlam (karşı taraf/hediye) ikinci kez çekilmez.
  const contextsKeyRef = useRef(
    cached ? cached.earningsTransactions.map((entry) => entry.id).join(',') : ''
  );
  const tabRef = useRef(tab);
  const loadedAtRef = useRef(cached?.loadedAt ?? 0);
  const loadedRevisionRef = useRef(getCoinWalletRevision());
  const loadedCreditRevisionRef = useRef(getCoinWalletCreditRevision());
  const scrollRef = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    tabRef.current = tab;
  }, [tab]);

  // Bildirim / bağlantı ile aynı ekrana yeni bir sekme parametresi gelirse
  // (ör. /wallet?tab=documents&doc=...) açık sekme güncellenir.
  useEffect(() => {
    const requested = parseTab(typeof params.tab === 'string' ? params.tab : undefined);
    if (!requested || requested === tabRef.current) return;
    if (!isEnabled(`wallet.tab_${requested}`)) return;
    queueMicrotask(() => {
      if (tabRef.current !== requested) setTab(requested);
    });
  }, [params.tab, isEnabled]);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'quiet') => {
      if (!screenOn) return <Redirect href="/" />;

      if (!user) return;
      const myId = user.id;
      const requestId = ++requestRef.current;
      const live = () => requestId === requestRef.current;
      if (mode === 'initial') setLoading(true);
      else if (mode === 'refresh') setRefreshing(true);
      if (mode !== 'quiet') setError(null);

      // Her blok kendi yanıtıyla yazılır: önce açık sekmenin kritik verisi
      // istenir, kalan bloklar ondan sonra arka planda tamamlanır. Böylece
      // ilk açılışta 9 istek birden ağı tıkamaz.
      const fail = (err: unknown) => {
        // Sessiz tazeleme başarısızsa eldeki cüzdan verisi korunur.
        if (!live() || mode === 'quiet') return;
        setError(err instanceof DataError ? err.messageKey : 'wallet.loadError');
      };

      const started = new Map<string, Promise<void>>();

      const runPackages = () =>
        fetchCoinPackages()
          .then((next) => {
            if (!live()) return;
            setPackages(next);
            setPackagesReady(true);
          })
          .catch((err) => {
            fail(err);
            if (live()) setPackagesReady(true);
          });
      const runConfig = () =>
        fetchPaymentConfig()
          .then((next) => {
            if (live()) setPaymentConfig(next);
          })
          .catch(() => undefined);
      const runWallet = () =>
        fetchCoinWallet()
          .then((next) => {
            if (!live()) return;
            publishCoinWallet(next);
            setWallet(next);
            loadedRevisionRef.current = getCoinWalletRevision();
            loadedCreditRevisionRef.current = getCoinWalletCreditRevision();
          })
          .catch(fail);
      const runLedger = () =>
        fetchCoinTransactions(100)
          .then(async (next) => {
            if (!live()) return;
            setCoinTransactions(next);
            setLedgerReady(true);
            const charges = await fetchCoinCallCharges(
              next.map((entry) => entry.callChargeId).filter((id): id is string => Boolean(id))
            ).catch(() => ({}) as Record<string, CoinCallCharge>);
            if (live()) setCallCharges(charges);
          })
          .catch((err) => {
            fail(err);
            if (live()) setLedgerReady(true);
          });
      const runOverview = () =>
        fetchEarningsOverview()
          .then((next) => {
            if (!live()) return;
            setOverview(next);
            // Profildeki kazanç sayacı da aynı değeri anında görsün.
            publishEarningsSummary({ userId: myId, balanceMinor: next.eligibility.balanceMinor });
          })
          .catch(fail);
      const runEarnings = () =>
        fetchEarningsTransactions(100)
          .then(async (next) => {
            if (!live()) return;
            setEarningsTransactions(next);
            setEarningsReady(true);
            // Karşı taraf / arama süresi / hediye bağlamı: yalnız satır kümesi
            // değiştiğinde çekilir; hata olursa satırlar yalın kalır.
            const key = next.map((entry) => entry.id).join(',');
            if (key === contextsKeyRef.current) return;
            try {
              const contexts = await fetchEarningContexts(next, myId);
              if (live()) {
                contextsKeyRef.current = key;
                setEarningContexts(contexts);
              }
            } catch {
              // sonraki tazelemede yeniden denenir
            }
          })
          .catch((err) => {
            fail(err);
            if (live()) setEarningsReady(true);
          });
      const runProfile = () =>
        fetchPublicProfilesByIds([myId])
          .then((map) => {
            if (live()) setMyProfile(map.get(myId) ?? null);
          })
          .catch(() => undefined);
      const runWithdrawals = () =>
        fetchWithdrawals(50)
          .then((next) => {
            if (live()) setWithdrawals(next);
          })
          .catch(fail);
      const runMethods = () =>
        fetchPayoutMethods()
          .then((next) => {
            if (live()) setPayoutMethods(next);
          })
          .catch(() => undefined);
      const runNotifications = () =>
        fetchFinanceNotifications(10)
          .then((next) => {
            if (live()) setNotifications(next);
          })
          .catch(() => undefined);
      // Belgeler ve gönderilen hediyeler isteğe bağlı bloklardır: hata bütün
      // cüzdanı düşürmez, yalnızca ilgili bölümde yeniden dene gösterilir.
      const runDocuments = () => {
        if (live()) {
          setDocumentsError(null);
          setDocumentsFetching(true);
        }
        return fetchMyWalletDocuments()
          .then((next) => {
            if (!live()) return;
            setDocuments(next);
            setDocumentsReady(true);
            setDocumentsFetching(false);
          })
          .catch((err) => {
            if (!live()) return;
            setDocumentsReady(true);
            setDocumentsFetching(false);
            // Sessiz tazelemede eldeki liste korunur; hata yüzeye taşınmaz.
            if (mode === 'quiet') return;
            setDocumentsError(
              err instanceof DataError ? err.messageKey : 'wallet.documents.loadError'
            );
          });
      };
      const runSentGifts = () => {
        if (live()) setSentGiftsError(null);
        return fetchMySentGifts(200)
          .then((next) => {
            if (!live()) return;
            setSentGifts(next);
            setSentGiftsReady(true);
          })
          .catch((err) => {
            if (!live()) return;
            setSentGiftsReady(true);
            if (mode === 'quiet') return;
            setSentGiftsError(
              err instanceof DataError ? err.messageKey : 'wallet.sentGifts.loadError'
            );
          });
      };

      const starters: Record<string, () => Promise<void>> = {
        packages: runPackages,
        config: runConfig,
        wallet: runWallet,
        ledger: runLedger,
        overview: runOverview,
        earnings: runEarnings,
        profile: runProfile,
        withdrawals: runWithdrawals,
        methods: runMethods,
        notifications: runNotifications,
        documents: runDocuments,
        gifts: runSentGifts,
      };
      const ensure = (key: string) => {
        let task = started.get(key);
        if (!task) {
          task = starters[key]();
          started.set(key, task);
        }
        return task;
      };

      const currentTab = tabRef.current;
      const criticalKeys =
        currentTab === 'packages'
          ? ['wallet', 'packages']
          : currentTab === 'documents'
            ? ['wallet', 'documents']
            : currentTab === 'spent' || currentTab === 'history'
              ? ['wallet', 'ledger']
              : currentTab === 'overview'
                ? ['wallet', 'overview', 'profile', 'earnings', 'withdrawals']
                : ['wallet', 'overview', 'packages'];
      const criticalTasks = criticalKeys.map(ensure);
      // Sekmenin kritik verisi gelince iskelet kalkar; kalan bloklar arkada dolar.
      await Promise.allSettled(criticalTasks);
      if (live()) setLoading(false);

      const secondaryKeys = Object.keys(starters).filter((key) => !criticalKeys.includes(key));
      const secondaryTasks = secondaryKeys.map(ensure);
      await Promise.allSettled([...criticalTasks, ...secondaryTasks]);
      // Superseded olsa bile bir sonraki yükleme kendi bayrağını yönetir;
      // burada yalnızca hâlâ güncel isek temizlenir.
      if (live()) {
        loadedAtRef.current = Date.now();
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  // Cüzdan zaten açıkken yeni bir belge bildirimi bağlantısı gelirse belge
  // odağı güncellenir ve liste tazelenir; ilk açılışta yükleme zaten tazedir.
  useEffect(() => {
    const nextDoc = typeof params.doc === 'string' && params.doc ? params.doc : null;
    if (!nextDoc) return;
    queueMicrotask(() => {
      setDocFocusId(nextDoc);
      if (loadedAtRef.current > 0) void loadRef.current('quiet');
    });
  }, [params.doc]);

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
    setEarningContexts(next?.earningContexts ?? {});
    setMyProfile(next?.myProfile ?? null);
    setWithdrawals(next?.withdrawals ?? []);
    setPayoutMethods(next?.payoutMethods ?? []);
    setNotifications(next?.notifications ?? []);
    setPaymentConfig(next?.paymentConfig ?? null);
    setDocuments(next?.documents ?? []);
    setSentGifts(next?.sentGifts ?? []);
    setDocFocusId(null);
    setDocumentsError(null);
    setSentGiftsError(null);
    setDocumentsFetching(false);
    setPurchaseNotice(null);
    setSelectedEntry(null);
    setError(null);
    setLoading(!next);
    setPackagesReady(Boolean(next));
    setLedgerReady(Boolean(next));
    setEarningsReady(Boolean(next));
    setDocumentsReady(Boolean(next));
    setSentGiftsReady(Boolean(next));
    setRefreshing(false);
  }

  useEffect(() => {
    const snapshot = user ? walletCache.get(user.id) ?? null : null;
    loadedAtRef.current = snapshot?.loadedAt ?? 0;
    contextsKeyRef.current = (snapshot?.earningsTransactions ?? [])
      .map((entry) => entry.id)
      .join(',');
  }, [user]);

  // Başarılı çekimler sonraki açılışlar için önbelleğe yazılır (state tetiklemez).
  // Bakiye ve kazanç özeti birlikte geldiyse yazılır; yarı yüklü anlık görüntü
  // kaydedilmez, aksi halde sonraki açılış eksik veriyle erken tazelamayı atlar.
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
      earningContexts,
      myProfile,
      withdrawals,
      payoutMethods,
      notifications,
      paymentConfig,
      documents,
      sentGifts,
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
    documents,
    earningContexts,
    earningsTransactions,
    myProfile,
    notifications,
    overview,
    packages,
    paymentConfig,
    payoutMethods,
    sentGifts,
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
      void hydrateCampaignAttribution();
      const cachedNow = walletCache.get(user.id) ?? null;
      const storedNow = getCoinWalletSnapshot(user.id);
      const storeIsNewer =
        getCoinWalletRevision() > loadedRevisionRef.current ||
        getCoinWalletCreditRevision() > loadedCreditRevisionRef.current ||
        Boolean(
          storedNow && (!cachedNow?.wallet || walletValuesDiffer(storedNow, cachedNow.wallet))
        );
      if (
        !storeIsNewer &&
        cachedNow?.wallet &&
        cachedNow.overview &&
        Date.now() - loadedAtRef.current < WALLET_REVALIDATE_MS
      ) {
        return;
      }
      // Önbellek varsa göstergesiz tazelenir; yoksa ilk yükleme iskeleti gösterilir.
      void loadRef.current(cachedNow ? 'quiet' : 'initial');
    }, [authLoading, user])
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [tab]);

  const pricing = useCoinPackagePricing(overview?.countryCode ?? null);
  const fxRate = pricing.fxRate;
  const fxQuote = pricing.fxRate ? pricing.fxQuote : null;

  const spentTransactions = useMemo(
    () =>
      coinTransactions.filter((entry) => entry.delta < 0),
    [coinTransactions]
  );

  const historyItems = useMemo(
    () => buildHistoryItems({ coinTransactions, earningsTransactions, withdrawals }),
    [coinTransactions, earningsTransactions, withdrawals]
  );

  const checkoutHandlers = useMemo(
    () => ({
      onNotice: (next: CheckoutNotice) => setPurchaseNotice(next),
      onPaid: () => void loadRef.current('quiet'),
    }),
    [setPurchaseNotice]
  );

  const pollPaymentStatus = useCallback(
    (
      paymentId: string,
      meta: { packageCode?: string | null; coins?: number | null; campaignCode?: string | null } = {}
    ) =>
      pollCheckoutStatus(
        paymentId,
        {
          surface: 'wallet',
          ...meta,
          campaignCode: meta.campaignCode ?? getCampaignAttributionCode(),
        },
        checkoutHandlers
      ),
    [checkoutHandlers]
  );

  // Web'de ödeme sağlayıcısı başarı sayfasına döndüğünde sunucu onayını bekle.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const paymentId = params.get('payment_id');
    if (!paymentId || params.get('checkout') !== 'success') return;
    const timer = setTimeout(() => {
      void pollPaymentStatus(paymentId);
    }, 0);
    return () => clearTimeout(timer);
  }, [pollPaymentStatus]);

  const handleBuy = useCallback(
    async (pkg: CoinPackage) => {
      const campaignCode = getCampaignAttributionCode();
      if (play.available) {
        setPurchaseNotice(null);
        play.buy(pkg, campaignCode ? { campaignCode } : undefined);
        return;
      }
      if (!paymentConfig?.configured) {
        setPurchaseNotice({ tone: 'info', message: 'wallet.paymentUnavailableTitle' });
        trackAction('checkout_unavailable', {
          packageCode: pkg.code,
          coins: pkg.totalCoins,
          channel: 'web',
          reason: 'not_configured',
        });
        return;
      }
      setPurchaseNotice(null);
      setBuyingId(pkg.id);
      trackAction('purchase_tapped', {
        packageCode: pkg.code,
        coins: pkg.totalCoins,
        channel: 'web',
        provider: paymentConfig.provider ?? null,
      });
      try {
        await startCardCheckout(
          pkg,
          {
            surface: 'wallet',
            provider: paymentConfig.provider ?? null,
            ...(campaignCode ? { campaignCode } : {}),
          },
          checkoutHandlers
        );
      } finally {
        setBuyingId(null);
      }
    },
    [checkoutHandlers, paymentConfig, play]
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

  const consumeDocFocus = useCallback(() => setDocFocusId(null), [setDocFocusId]);

  // Cüzdandaki "belge eklendi" bildirimi: Belgeler sekmesine geçilir, belge
  // kendiliğinden açılır ve bildirim okundu işaretlenir.
  const openDocumentNotification = useCallback((notification: FinanceNotification) => {
    const payload = notification.payload ?? {};
    const documentId =
      typeof payload.document_id === 'string' && payload.document_id
        ? payload.document_id
        : null;
    if (documentId) setDocFocusId(documentId);
    setTab('documents');
    if (loadedAtRef.current > 0) void loadRef.current('quiet');
    if (!notification.readAt) {
      void markFinanceNotificationsRead(notification.id)
        .then(() => {
          setNotifications((prev) =>
            prev.map((item) =>
              item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item
            )
          );
          setOverview((prev) =>
            prev
              ? { ...prev, unreadNotifications: Math.max(0, prev.unreadNotifications - 1) }
              : prev
          );
        })
        .catch(() => undefined);
    }
  }, [setDocFocusId, setNotifications, setOverview]);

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

  if (loading && !wallet) {
    return (
      <Screen scroll={false} style={{ flex: 1 }} edges={['top', 'bottom']}>
        <BackHeader title={t('wallet.title')} />
        <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.sm, gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: v.soft }} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={{ width: 130, height: 14, borderRadius: 7, backgroundColor: v.soft }} />
              <View style={{ width: 170, height: 10, borderRadius: 5, backgroundColor: v.soft }} />
            </View>
          </View>
          <View style={{ height: 186, borderRadius: radius.xl, backgroundColor: v.soft }} />
          <View style={{ height: 88, borderRadius: radius.xl, backgroundColor: v.soft }} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {[0, 1, 2, 3].map((slot) => (
              <View
                key={slot}
                style={{ flex: 1, height: 56, borderRadius: radius.lg, backgroundColor: v.soft }}
              />
            ))}
          </View>
          <View style={{ height: 68, borderRadius: radius.lg, backgroundColor: v.soft }} />
          <View style={{ height: 68, borderRadius: radius.lg, backgroundColor: v.soft }} />
        </View>
      </Screen>
    );
  }

  const configured = paymentConfig?.configured === true || play.available;
  const tabReady = Boolean(wallet) && (
    tab === 'packages'
      ? packagesReady
      : tab === 'spent'
        ? ledgerReady
        : tab === 'documents'
          ? documentsReady
          : tab === 'history'
            ? ledgerReady && earningsReady
            : Boolean(overview)
  );

  // renderTab hoisted bir fonksiyon; oturum daraltmasını kapanışa taşı.
  const account = user;
  function renderTab() {
    if (!wallet) return null;
    if (!isEnabled(`wallet.tab_${tab}`)) return null;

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
            pricing={pricing}
            purchaseNotice={purchaseNotice}
            needCoins={needCoins}
            onBuy={(pkg) => void handleBuy(pkg)}
          />
        );
      case 'earned':
        if (!overview) return null;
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
            sentGifts={sentGifts}
            sentGiftsReady={sentGiftsReady}
            sentGiftsError={sentGiftsError}
            onRetrySentGifts={() => void loadRef.current('refresh')}
            onPressEntry={setSelectedEntry}
          />
        );
      case 'documents':
        return (
          <DocumentsTab
            documents={documents}
            loading={documentsFetching || !documentsReady}
            error={documentsError}
            focusDocId={docFocusId}
            onFocusConsumed={consumeDocFocus}
            onRetry={() => void loadRef.current('refresh')}
          />
        );
      case 'withdraw':
        if (!overview) return null;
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
        if (!overview) return null;
        return (
          <WalletHomeTab
            userId={account.id}
            email={account.email ?? null}
            myProfile={myProfile}
            wallet={wallet}
            overview={overview}
            earningsTransactions={earningsTransactions}
            withdrawals={withdrawals}
            earningContexts={earningContexts}
            notifications={notifications}
            markingRead={markingRead}
            onMarkRead={() => void handleMarkRead()}
            onOpenTab={setTab}
            onKyc={() => router.push('/earnings/kyc')}
            onManageBank={() => router.push('/earnings/methods')}
            hasPayoutMethod={payoutMethods.length > 0}
            onEarningPress={openEarning}
            onWithdrawalPress={openWithdrawal}
            onOpenDocumentNotification={openDocumentNotification}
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

      {/* Ana sayfa temiz kalır; sekme çipleri yalnız alt ekranlarda görünür. */}
      {tab !== 'overview' ? <WalletTabBar active={tab} onChange={setTab} /> : null}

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
            <Button
              label={t('common.retry')}
              onPress={() => void loadRef.current('initial')}
              style={{ backgroundColor: SIGO_BRAND.primary }}
            />
          </View>
        ) : null}

        <ModuleNotes module="wallet" />

        <InfoRequestBanner />

        {tabReady ? (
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
