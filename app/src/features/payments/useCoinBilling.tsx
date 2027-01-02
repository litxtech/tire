import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Platform } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { trackAction } from '@/features/activity/tracker';
import { clearCampaignAttribution } from '@/features/campaigns/campaignAttribution';
import { fetchCoinPackages, fetchCoinWallet } from '@/features/coins/api';
import type { CoinPackage } from '@/features/coins/packages';
import {
  hasStorePrice,
  storeCatalogLoaded,
} from '@/features/coins/useCoinPackagePricing';
import { creditCoinWallet, publishCoinWallet } from '@/features/coins/walletStore';
import { ApiError } from '@/services/errors';
import { verifyAppleCoinPurchase, type CoinPurchaseVerification } from './api';
import { verifyPlayPurchase, type PlayPurchaseVerification } from './playApi';
import { scheduleCoinPurchaseReviewPrompt } from '@/features/storeReview/prompt';
import {
  coinProductIdFor,
  coinProductIdList,
  isCoinStoreSku,
  packageCodeForCoinProductId,
} from './coinProducts';

// expo-iap native modülü gerektirir; development build'de bulunmayabilir.
let useIAP: any;
let finishTransaction: any;
let ErrorCode: any;
type Purchase = any;
try {
  const iap = require('expo-iap');
  useIAP = iap.useIAP;
  finishTransaction = iap.finishTransaction;
  ErrorCode = iap.ErrorCode;
} catch {
  // Native modül yoksa mağaza bağlantısı kurulmaz; satın alma hata bildirir.
  useIAP = () => ({
    connected: false,
    products: [],
    availablePurchases: [],
    currentPurchase: null,
    currentPurchaseError: null,
    initConnection: async () => {},
    reconnect: async () => false,
    getProducts: async () => [],
    getAvailablePurchases: async () => {},
    requestPurchase: async () => {},
    fetchProducts: async () => {},
  });
  finishTransaction = async () => {};
  ErrorCode = {
    UserCancelled: 'user-cancelled',
    PurchaseInProgress: 'purchase-in-progress',
    AlreadyOwned: 'already-owned',
  };
}

export interface CoinPriceInfo {
  displayPrice: string;
  currency: string;
}

export type CoinPurchaseError = 'cancelled' | 'failed' | 'verify' | 'pending';

/** Sunucu doğrulaması tamamlanan satın alma; bakiyeye anında yansıtılır. */
export interface CoinCredit {
  coins: number;
  baseCoins: number;
  bonusCoins: number;
  packageCode: string;
  paymentId: string;
}

interface CoinBillingEvents {
  creditEvent: { version: number; credit: CoinCredit } | null;
  errorEvent: { version: number; code: CoinPurchaseError } | null;
}

interface CoinBillingContextValue extends CoinBillingEvents {
  /** Mağaza satın alımı bu platformda kullanılabilir mi. */
  available: boolean;
  connected: boolean;
  verifying: boolean;
  buyingCode: string | null;
  priceByCode: Record<string, CoinPriceInfo>;
  buy: (pkg: CoinPackage, options?: CoinBuyOptions) => void;
}

/**
 * Mağaza satın alma seçenekleri. `callId` yalnızca görüşme içi mağazadan
 * gelir: sunucu doğrulamasında paket satışını görüşmenin karşı tarafına
 * (satışı yaptıran taraf) atfetmek için kullanılır. Diğer yüzeylerde boştur.
 */
export interface CoinBuyOptions {
  callId?: string | null;
  /** Kullanıcının dokunduğu coin kampanyasının kodu (son tıklama atfı). */
  campaignCode?: string | null;
}

const CoinBillingContext = createContext<CoinBillingContextValue | null>(null);

/** Bağlantı kurulumu takılırsa kullanıcıyı süresiz bekletmemek için üst sınır. */
const CONNECT_TIMEOUT_MS = 8_000;
const PRODUCTS_TIMEOUT_MS = 4_000;
/** Katalog eşlemesi için beklenecek üst sınır; sonrası "ödeme bekliyor" denir. */
const CATALOG_WAIT_MS = 20_000;

function after(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Uygulama kökünde tek kez bağlanır: mağaza bağlantısı ve ürün fiyatları
 * açılışta hazırlanır, satın alma sayfası açıldığında bekleme olmaz. Tek bir
 * dinleyici satın almaları işlediği için aynı işlem iki kez doğrulanmaz.
 */
export function CoinBillingProvider({ children }: { children: ReactNode }) {
  const isIOS = Platform.OS === 'ios';
  const isAndroid = Platform.OS === 'android';
  const supported = isIOS || isAndroid;

  const { user } = useAuth();
  const accountId = user?.id ?? null;
  const accountIdRef = useRef<string | null>(accountId);
  useEffect(() => {
    accountIdRef.current = accountId;
  }, [accountId]);

  // Mağaza SKU listesi sunucudaki `coin_packages.store_product_id` değerinden
  // gelir: admin'de eklenen yeni paket, uygulamanın mağazadan fiyatını
  // çekebilmesi için ayrıca derleme gerektirmez. Katalog inene kadar kod içinde
  // sabitlenmiş yedek liste kullanılır.
  const [catalogVersion, setCatalogVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    void fetchCoinPackages()
      .then(() => {
        if (alive) setCatalogVersion((v) => v + 1);
      })
      .catch(() => {
        // Katalog okunamazsa yedek eşlemeyle devam edilir; satın alma yine çalışır.
      });
    return () => {
      alive = false;
    };
  }, [accountId]);

  const [buyingCode, setBuyingCode] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [creditEvent, setCreditEvent] = useState<CoinBillingEvents['creditEvent']>(null);
  const [errorEvent, setErrorEvent] = useState<CoinBillingEvents['errorEvent']>(null);

  const creditVersionRef = useRef(0);
  const errorVersionRef = useRef(0);
  const pendingPackageRef = useRef<CoinPackage | null>(null);
  /** Aktif görüşme içi satın almada satış atfı için görüşme kimliği. */
  const pendingCallIdRef = useRef<string | null>(null);
  /** Mağaza doğrulamasına taşınacak kampanya kodu. */
  const pendingCampaignCodeRef = useRef<string | null>(null);
  const connectingRef = useRef<Promise<boolean> | null>(null);

  const publishError = useCallback(
    (code: CoinPurchaseError, extra: Record<string, string | number | boolean | null> = {}) => {
    // Satın alma hunisi: mağaza bağlantısı, kullanıcı iptali ve doğrulama
    // adımları ayrı ayrı ölçülür; hangi paketin yarıda kaldığı pendingPackageRef'ten gelir.
    trackAction(`purchase_${code}`, {
      packageCode: pendingPackageRef.current?.code ?? null,
      platform: Platform.OS,
      ...extra,
    });
    errorVersionRef.current += 1;
    setErrorEvent({ version: errorVersionRef.current, code });
    },
    []
  );

  const publishCredit = useCallback((credit: CoinCredit) => {
    creditVersionRef.current += 1;
    setCreditEvent({ version: creditVersionRef.current, credit });
  }, []);

  /** Aynı jetonun (oturum içinde) ikinci kez doğrulanmasını engeller. */
  const pendingTokensRef = useRef(new Set<string>());
  /** Bildirilmiş doğrulanamaz işlemler: StoreKit aynı işlemi her ön plana
   *  geçişte yeniden ilettiği için olay satırı başına değil oturumda bir kez. */
  const reportedRef = useRef(new Set<string>());
  /** Katalog inmeden gelen coin işlemleri; katalog gelince yeniden denenir. */
  const parkedRef = useRef<{ purchase: Purchase; silent: boolean }[]>([]);
  const [recoveryTick, setRecoveryTick] = useState(0);

  const handlePurchase = useCallback(
    async (purchase: Purchase, options: { silent?: boolean } = {}) => {
      const productId = typeof purchase?.productId === 'string' ? purchase.productId : '';
      const token = typeof purchase?.purchaseToken === 'string' ? purchase.purchaseToken : '';
      const code = packageCodeForCoinProductId(productId);

      // expo-iap satın alınmaları tüm dinleyicilere iletir: VIP/abonelik işlemi
      // bu kancanın işi değil, sahibi doğrulayıp bitirir. Burada hata yayınlamak
      // ve işlemi bitirmeden dönmek, kurucunun iOS cihazında iki günde 553
      // `purchase_failed` satırı üreten döngüydü (hata ayıklama notu:
      // docs/odeme-sizintisi-2026-12-25.md §1).
      if (!code && !isCoinStoreSku(productId)) return;

      if (!code) {
        // Coin SKU'su, ama sunucu kataloğu henüz inmemiş: işlemi bitirme,
        // katalog geldiğinde aynı satın almayı yeniden işleme.
        if (!parkedRef.current.some((entry) => entry.purchase === purchase)) {
          parkedRef.current.push({ purchase, silent: Boolean(options.silent) });
          if (!options.silent) {
            // Katalog bir türlü inmezse işlem kaybolmaz (mağazada açık kalır,
            // sonraki açılışta doğrulanır); sadece arayüzü bekletme.
            setTimeout(() => {
              if (!parkedRef.current.some((entry) => entry.purchase === purchase)) return;
              publishError('pending', { productId, reason: 'catalog_pending' });
              setBuyingCode(null);
              setVerifying(false);
            }, CATALOG_WAIT_MS);
          }
        }
        return;
      }

      if (!token) {
        // Jeton yoksa doğrulama imkânsız; açık kalan işlem her ön plana
        // geçişte geri gelir. Oturumda bir kez bildir, sonra mağazadan al.
        if (!reportedRef.current.has(productId)) {
          reportedRef.current.add(productId);
          if (!options.silent) {
            publishError('failed', { productId, reason: 'missing_token' });
            setBuyingCode(null);
          }
        }
        try {
          await finishTransaction({ purchase, isConsumable: true });
        } catch {
          // Mağaza tüketimi başarısız: sonraki açılışta yine denenir.
        }
        return;
      }

      // Sessiz kurtarma (açılışta bekleyen işlem) görüşme bağlamı taşımaz;
      // atıf yalnızca kullanıcının o an başlattığı satın almada iletilir.
      const callId = options.silent ? null : pendingCallIdRef.current;
      const campaignCode = options.silent ? null : pendingCampaignCodeRef.current;

      // Aynı satın alma birkaç kanaldan (anlık olay + kurtarma) gelebilir.
      const tokenKey = `${productId}:${token}`;
      if (pendingTokensRef.current.has(tokenKey)) return;
      pendingTokensRef.current.add(tokenKey);

      // Google Play ödemeyi henüz onaylamamışsa doğrulama beklemeye alınır;
      // ödeme tamamlandığında mağaza satın almayı yeniden iletir/ön plana
      // gelişte kurtarma doğrular.
      if (!isIOS && purchase?.purchaseState === 'pending') {
        pendingTokensRef.current.delete(tokenKey);
        publishError('pending');
        setBuyingCode(null);
        pendingPackageRef.current = null;
        pendingCallIdRef.current = null;
        pendingCampaignCodeRef.current = null;
        return;
      }

      if (!options.silent) setVerifying(true);
      try {
        let result: CoinPurchaseVerification | PlayPurchaseVerification;
        if (isIOS) {
          result = await verifyAppleCoinPurchase({
            productId,
            purchaseToken: token,
            transactionId: purchase.transactionId ?? null,
            environment: purchase.environmentIOS ?? null,
            ...(callId ? { callId } : {}),
            ...(campaignCode ? { campaignCode } : {}),
          });
        } else {
          result = await verifyPlayPurchase(productId, token, callId, campaignCode);
        }
        // Sunucu coinleri ekledi: bakiye anında yansıtılır, mağaza tüketimi
        // başarısız olsa bile kullanıcıya kredisi görünür.
        const coins = typeof result.coins === 'number' && result.coins > 0 ? result.coins : 0;
        if (coins > 0) {
          const pkg = pendingPackageRef.current;
          const credit: CoinCredit = {
            coins,
            baseCoins: pkg?.baseCoins ?? coins,
            bonusCoins: pkg?.bonusCoins ?? 0,
            packageCode: code,
            paymentId: result.paymentId,
          };
          // Bakiye ikinci ağ turu beklemeden güncellenir. Kurtarma akışında
          // iyimser ekleme yapılmaz: mağaza aynı işlemi tekrar döndürebilir,
          // sunucudaki kesin bakiye olduğu gibi yayınlanır.
          if (!options.silent) {
            creditCoinWallet({
              userId: accountIdRef.current,
              coins,
              baseCoins: credit.baseCoins,
              bonusCoins: credit.bonusCoins,
            });
          }
          publishCredit(credit);
          if (!options.silent) {
            trackAction('purchase_completed', { coins, packageCode: code ?? null });
            if (campaignCode) clearCampaignAttribution(campaignCode);
            // Kredi kesinleştikten sonra değerlendirme anı: kazanılan bakiye
            // ekrana oturdu, sheet kapandı. Ortak 90 gün / 2 istek defterini
            // görüşme akışıyla paylaşır, yalnız Android'de zamanlayıcı kurar.
            scheduleCoinPurchaseReviewPrompt({ packageCode: code ?? null, coins });
          }
          // Kesin değerler (satın alınan/bonus kırılımı) arkada uzlaştırılır.
          fetchCoinWallet()
            .then(publishCoinWallet)
            .catch(() => undefined);
        }

        // Tüketim başarısız olursa işlem açık kalır; tekrar denenebilir.
        try {
          await finishTransaction({ purchase, isConsumable: true });
        } catch {
          // Coinler zaten hesaba yazıldı; mağaza tarafı sonraki açılışta kapanır.
        }
      } catch (error) {
        // Doğrulanamayan satın alma açık kalır; mağaza otomatik iade eder.
        const reason =
          error instanceof ApiError ? error.message : error instanceof Error ? error.message : '';
        console.warn('[coin-billing] purchase verification failed', {
          status: error instanceof ApiError ? error.status : undefined,
          reason,
        });
        if (reason === 'purchase_pending') {
          // Ödeme tamamlanınca kurtarma yeniden doğrular; jeton serbest bırakılır.
          pendingTokensRef.current.delete(tokenKey);
          publishError('pending');
        } else {
          publishError('verify');
        }
      } finally {
        pendingPackageRef.current = null;
        pendingCallIdRef.current = null;
        pendingCampaignCodeRef.current = null;
        if (!options.silent) {
          setVerifying(false);
          setBuyingCode(null);
        }
      }
    },
    [isIOS, publishCredit, publishError]
  );

  const { connected, products, availablePurchases, fetchProducts, getAvailablePurchases, requestPurchase, reconnect } = useIAP({
    // Google Play External Content Links programı, bağlantının Play Billing
    // API'siyle açılmasını şart koşuyor; o API'ler yalnızca istemci bağlantısı
    // kurulurken program bildirilirse çalışıyor (BİL 8.2.1+). Satın alma
    // akışını değiştirmez: Play uygun olmayan cihaz/hesap için API'leri
    // reddeder, coin satın alımı aynen devam eder.
    ...(isAndroid ? { enableBillingProgramAndroid: 'external-content-link' } : {}),
    onPurchaseSuccess: (purchase: any) => {
      void handlePurchase(purchase);
    },
    onPurchaseError: (purchaseError: any) => {
      setBuyingCode(null);
      pendingPackageRef.current = null;
      pendingCallIdRef.current = null;
      pendingCampaignCodeRef.current = null;
      if (purchaseError?.code === ErrorCode.UserCancelled) {
        publishError('cancelled');
        return;
      }
      if (purchaseError?.code === ErrorCode.PurchaseInProgress) return;
      // Ürün zaten satın alınmış ama tüketilmemiş: yarım kalan işlem
      // doğrulanıp bakiyeye yansıtılır; yeni bir satın alma açılmaz.
      if (purchaseError?.code === ErrorCode.AlreadyOwned) {
        setRecoveryTick((value) => value + 1);
        return;
      }
      publishError('failed');
    },
  });

  const connectedRef = useRef(connected);
  useEffect(() => {
    connectedRef.current = connected;
  }, [connected]);

  const reconnectRef = useRef(reconnect);
  const fetchProductsRef = useRef(fetchProducts);
  const requestPurchaseRef = useRef(requestPurchase);
  const getAvailablePurchasesRef = useRef(getAvailablePurchases);
  useEffect(() => {
    reconnectRef.current = reconnect;
    fetchProductsRef.current = fetchProducts;
    requestPurchaseRef.current = requestPurchase;
    getAvailablePurchasesRef.current = getAvailablePurchases;
  }, [fetchProducts, getAvailablePurchases, reconnect, requestPurchase]);

  /**
   * Mağazada tüketilmeden bekleyen satın almaları listeler. Uygulama kapalıyken
   * ya da doğrulama anında ağ hata verdiğinde ödenmiş satın alma kaybolmaz;
   * uygulama açılışında/ön plana gelişte yeniden doğrulanır.
   */
  const refreshAvailablePurchases = useCallback(() => {
    if (!supported) return;
    try {
      void Promise.resolve(getAvailablePurchasesRef.current?.())
        .then(() => undefined)
        .catch(() => undefined);
    } catch {
      // Mağaza sorgusu kurulamadıysa yarım kalan işlem sonraki açılışta denenir.
    }
  }, [supported]);

  useEffect(() => {
    if (!connected) return;
    refreshAvailablePurchases();
  }, [connected, refreshAvailablePurchases]);

  useEffect(() => {
    if (!supported) return;
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active' && connectedRef.current) refreshAvailablePurchases();
    });
    return () => subscription.remove();
  }, [refreshAvailablePurchases, supported]);

  useEffect(() => {
    if (!connected || !availablePurchases?.length) return;
    // Mağaza durumu React dışı bir kaynak; doğrulama bir sonraki turda başlatılır.
    const timer = setTimeout(() => {
      for (const purchase of availablePurchases) {
        void handlePurchase(purchase, { silent: true });
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [availablePurchases, connected, handlePurchase]);

  useEffect(() => {
    if (recoveryTick === 0 || !connected) return;
    refreshAvailablePurchases();
  }, [recoveryTick, connected, refreshAvailablePurchases]);

  // Sunucu kataloğu indi: eşleme için bekletilen coin işlemleri şimdi çözülür.
  useEffect(() => {
    if (!catalogVersion) return;
    const parked = parkedRef.current.splice(0);
    for (const entry of parked) {
      void handlePurchase(entry.purchase, { silent: entry.silent });
    }
  }, [catalogVersion, handlePurchase]);

  // Ürünler mağazada hazır olduğunda fiyatlar arka planda çekilir.
  useEffect(() => {
    if (!supported || !connected) return;
    void Promise.resolve(
      fetchProductsRef.current({ skus: coinProductIdList(), type: 'in-app' })
    ).catch(() => {
      // Ürünler mağazada yayında değilse fiyatlar sunucudan gösterilir.
    });
  }, [connected, supported, catalogVersion]);

  // Mağaza ürünleri geldiği anda fiyatlar hazır olur; ayrı bir durum/effect yok.
  const priceByCode = useMemo<Record<string, CoinPriceInfo>>(() => {
    if (!supported) return {};
    const next: Record<string, CoinPriceInfo> = {};
    for (const product of products) {
      const code = packageCodeForCoinProductId(product.id);
      if (!code) continue;
      next[code] = { displayPrice: product.displayPrice, currency: product.currency };
    }
    return next;
  }, [products, supported]);

  const buy = useCallback(
    (pkg: CoinPackage, options?: CoinBuyOptions) => {
      if (!supported) {
        publishError('failed');
        return;
      }
      // Aynı anda ikinci bir mağaza isteği açılmasın (çift dokunma).
      if (buyingCode) return;
      // SKU önce sunucudaki paket kaydından alınır; kod içindeki sabit eşleme
      // yalnızca yedektir.
      const productId = coinProductIdFor(pkg.code, pkg.storeProductId);
      if (!productId) {
        publishError('failed');
        return;
      }
      // Mağaza kataloğu yüklendiği halde bu SKU'nun fiyatı yoksa ürün Play/App
      // Store'da satışta değildir; isteği yollamak "ürün kullanılamıyor" hatası
      // üretir. Burada düşür, kart zaten kilitli gösterir.
      if (storeCatalogLoaded(priceByCode) && !hasStorePrice(priceByCode, pkg.code)) {
        publishError('failed', { productId, reason: 'product_not_on_sale' });
        return;
      }
      if (isIOS && !accountIdRef.current) {
        publishError('failed');
        return;
      }

      pendingPackageRef.current = pkg;
      pendingCallIdRef.current = options?.callId ?? null;
      pendingCampaignCodeRef.current = options?.campaignCode ?? null;
      setBuyingCode(pkg.code);
      trackAction('purchase_tapped', {
        packageCode: pkg.code,
        coins: pkg.totalCoins,
        channel: 'store',
        platform: Platform.OS,
        connected: connectedRef.current,
      });

      void (async () => {
        try {
          // Mağaza bağlantısı henüz kurulmadıysa satın almayı düşürmek yerine bekle.
          let ready = connectedRef.current;
          if (!ready) {
            if (!connectingRef.current) {
              connectingRef.current = Promise.race([
                Promise.resolve(reconnectRef.current?.() ?? false),
                after(CONNECT_TIMEOUT_MS).then(() => false),
              ]).finally(() => {
                connectingRef.current = null;
              });
            }
            ready = await connectingRef.current;
          }
          if (!ready) {
            publishError('failed');
            setBuyingCode(null);
            pendingPackageRef.current = null;
            pendingCallIdRef.current = null;
            pendingCampaignCodeRef.current = null;
            return;
          }

          // Fiyatlar gelmediyse satın almayı engelleme; SKU ile doğrudan iste.
          if (Object.keys(priceByCode).length === 0) {
            await Promise.race([
              Promise.resolve(
                fetchProductsRef.current({ skus: coinProductIdList(), type: 'in-app' })
              ).catch(() => undefined),
              after(PRODUCTS_TIMEOUT_MS),
            ]);
          }

          const request = isIOS
            ? {
                request: {
                  apple: {
                    sku: productId,
                    ...(accountIdRef.current ? { appAccountToken: accountIdRef.current } : {}),
                  },
                },
                type: 'in-app',
              }
            : { request: { google: { skus: [productId] } }, type: 'in-app' };
          await requestPurchaseRef.current(request);
        } catch {
          publishError('failed');
          setBuyingCode(null);
          pendingPackageRef.current = null;
          pendingCallIdRef.current = null;
          pendingCampaignCodeRef.current = null;
        }
      })();
    },
    [buyingCode, isIOS, priceByCode, publishError, supported]
  );

  // Bağlam değeri bellekte tutulur: sağlayıcı herhangi bir nedenle yeniden
  // çizildiğinde (mağaza ürünü geldiğinde, AppState olayında) içerideki
  // tüketiciler — coin satın alma sayfası, çağrı içi mağaza, cüzdan — boşuna
  // yeniden çizilmez. Alanların kendisi zaten durum/memo olduğundan davranış
  // aynıdır; yalnızca nesne kimliği kararlı hale gelir.
  const contextValue = useMemo<CoinBillingContextValue>(
    () => ({
      available: supported,
      connected,
      verifying,
      buyingCode,
      priceByCode,
      creditEvent,
      errorEvent,
      buy,
    }),
    [buy, connected, creditEvent, errorEvent, priceByCode, supported, verifying, buyingCode]
  );

  return (
    <CoinBillingContext.Provider value={contextValue}>
      {children}
    </CoinBillingContext.Provider>
  );
}

interface UseCoinBillingOptions {
  /** Sunucu coinleri ekledikten sonra çağrılır; bakiye zaten güncellenmiştir. */
  onCredited?: (credit: CoinCredit) => void;
  /** Yeni bir satın alma hatasında çağrılır; iptal edilen işlemler sessizdir. */
  onError?: (error: CoinPurchaseError) => void;
}

/**
 * Ekranlardan satın alma durumuna erişim. Mağaza bağlantısı ve dinleyiciler
 * `CoinBillingProvider` içinde tektir; bu kanca yalnızca durumu okur ve
 * ekrana özel olay geri çağrılarını iletir.
 */
export function useCoinBilling({ onCredited, onError }: UseCoinBillingOptions = {}) {
  const billing = useContext(CoinBillingContext);
  if (!billing) {
    throw new Error('useCoinBilling must be used within CoinBillingProvider');
  }

  const onCreditedRef = useRef(onCredited);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onCreditedRef.current = onCredited;
    onErrorRef.current = onError;
  }, [onCredited, onError]);

  // Ekran sonradan açıldığında eski olay yeniden gösterilmez.
  const lastCreditVersion = useRef(billing.creditEvent?.version ?? 0);
  useEffect(() => {
    const event = billing.creditEvent;
    if (!event || event.version === lastCreditVersion.current) return;
    lastCreditVersion.current = event.version;
    onCreditedRef.current?.(event.credit);
  }, [billing.creditEvent]);

  const lastErrorVersion = useRef(billing.errorEvent?.version ?? 0);
  useEffect(() => {
    const event = billing.errorEvent;
    if (!event || event.version === lastErrorVersion.current) return;
    lastErrorVersion.current = event.version;
    onErrorRef.current?.(event.code);
  }, [billing.errorEvent]);

  return billing;
}
