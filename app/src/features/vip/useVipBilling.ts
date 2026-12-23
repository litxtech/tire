import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { trackAction } from '@/features/activity/tracker';
import { ApiError } from '@/services/errors';
import { verifyAppleVipPurchase, verifyGoogleVipPurchase } from './api';
import { getVipSnapshot, loadVipStatus, refreshVipStatus } from './statusStore';
import type { VipProduct } from './types';

/**
 * expo-iap yerel modülü development build'de bulunmayabilir. Modül yoksa
 * satın alma kapalı kalır; VIP yalnızca sunucu doğrulamasıyla açılır.
 */
let iap: any = null;
try {
  iap = require('expo-iap');
} catch {
  iap = null;
}

const STUB = {
  connected: false,
  subscriptions: [],
  initConnection: async () => {},
  fetchProducts: async () => {},
  requestPurchase: async () => {},
};

const useStoreIAP: (options: any) => any = iap ? iap.useIAP : () => STUB;

const ErrorCode = iap?.ErrorCode ?? {
  UserCancelled: 'E_USER_CANCELLED',
  PurchaseInProgress: 'E_PURCHASE_IN_PROGRESS',
};

export type VipPurchaseError =
  | 'cancelled'
  | 'failed'
  | 'verify'
  | 'notConfigured'
  | 'storeUnavailable'
  | null;

interface StorePrice {
  displayPrice: string;
  currency: string;
  productId: string;
  offerToken: string | null;
}

interface UseVipBillingOptions {
  products: VipProduct[];
  /** Sunucu VIP durumunu güncelledikten sonra çağrılır. */
  onVerified?: () => void;
}

function isNotConfigured(error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.status === 503) return true;
    return /not_configured/.test(error.message);
  }
  return false;
}

let storeSyncInFlight: Promise<boolean> | null = null;
const storeVerifyInFlight = new Set<string>();

/**
 * Uygulama açılışı ve ön plana dönüşte mağazadaki etkin VIP aboneliklerini
 * sunucuya sessizce doğrular. Yenilenen dönem (renewal) ve cihaz değişimi
 * mağaza webhook'u olmadan da süre bitimini uzatır; hatalar kullanıcıya
 * gösterilmez ve bir sonraki ön plana gelişte yeniden denenir.
 */
export function syncVipPurchasesFromStore(): Promise<boolean> {
  const isIOS = Platform.OS === 'ios';
  const isAndroid = Platform.OS === 'android';
  if (!iap || (!isIOS && !isAndroid)) return Promise.resolve(false);
  if (storeSyncInFlight) return storeSyncInFlight;
  const run = async (): Promise<boolean> => {
    const snapshot = getVipSnapshot() ?? (await loadVipStatus());
    const products = snapshot?.products ?? [];
    const knownProductIds = new Set<string>();
    for (const product of products) {
      const storeId = isIOS ? product.appleProductId : product.googleProductId;
      if (storeId) knownProductIds.add(storeId);
    }
    if (knownProductIds.size === 0) return false;
    try {
      if (typeof iap.initConnection === 'function') {
        try {
          await iap.initConnection();
        } catch {
          // Bağlantı zaten kurulu olabilir; sorgu yine denenir.
        }
      }
      const purchases = ((await iap.getAvailablePurchases()) ?? []) as any[];
      let applied = false;
      for (const purchase of purchases) {
        const token = typeof purchase?.purchaseToken === 'string' ? purchase.purchaseToken : '';
        const productId = typeof purchase?.productId === 'string' ? purchase.productId : '';
        if (!token || !knownProductIds.has(productId)) continue;
        const key = `${purchase.transactionId ?? purchase.id ?? token}`;
        if (storeVerifyInFlight.has(key)) continue;
        storeVerifyInFlight.add(key);
        try {
          if (isIOS) {
            await verifyAppleVipPurchase({
              productId,
              purchaseToken: token,
              transactionId: purchase.transactionId ?? purchase.id ?? null,
              originalTransactionId: purchase.originalTransactionIdentifierIOS ?? null,
              environment: purchase.environmentIOS ?? null,
              appAccountToken: purchase.appAccountToken ?? null,
            });
          } else {
            await verifyGoogleVipPurchase({ productId, purchaseToken: token });
          }
          applied = true;
          try {
            await iap.finishTransaction({ purchase, isConsumable: false });
          } catch {
            // Doğrulama tamamlandı; kapanış hatası sonraki açılışta telafi edilir.
          }
        } catch {
          // Tek kalemin hatası diğerlerini durdurmaz.
        } finally {
          storeVerifyInFlight.delete(key);
        }
      }
      if (applied) await refreshVipStatus().catch(() => null);
      return applied;
    } catch {
      return false;
    }
  };
  storeSyncInFlight = run().finally(() => {
    storeSyncInFlight = null;
  });
  return storeSyncInFlight;
}

export function useVipBilling({ products, onVerified }: UseVipBillingOptions) {
  const isIOS = Platform.OS === 'ios';
  const isAndroid = Platform.OS === 'android';
  const supported = Boolean(iap) && (isIOS || isAndroid);
  const { user } = useAuth();
  /** Mağaza işlemi bu hesaba bağlanır; sunucu başka hesaba devri reddeder. */
  const accountId = user?.id ?? null;
  const obfuscatedAccountId = accountId ? accountId.replace(/-/g, '') : null;

  const [buyingCode, setBuyingCode] = useState<string | null>(null);
  const [verifyingCode, setVerifyingCode] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<VipPurchaseError>(null);
  const [lastRestoreCount, setLastRestoreCount] = useState<number | null>(null);
  const verifyingRef = useRef<Set<string>>(new Set());
  const onVerifiedRef = useRef(onVerified);
  useEffect(() => {
    onVerifiedRef.current = onVerified;
  }, [onVerified]);

  const productIdToCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const product of products) {
      const storeId = isIOS ? product.appleProductId : product.googleProductId;
      if (storeId) map.set(storeId, product.code);
    }
    return map;
  }, [products, isIOS]);

  const skus = useMemo(() => [...productIdToCode.keys()], [productIdToCode]);

  const handlePurchase = useCallback(
    async (purchase: any) => {
      const token = typeof purchase?.purchaseToken === 'string' ? purchase.purchaseToken : '';
      const productId = typeof purchase?.productId === 'string' ? purchase.productId : '';
      const code = productIdToCode.get(productId);
      if (!token || !code) {
        setBuyingCode(null);
        setError('failed');
        trackAction('vip_purchase_failed', { reason: 'unknown_product', productId });
        return;
      }
      // Aynı işlemin tekrar dinlenmesi çift doğrulama çağrısı üretmesin;
      // sunucu yine de idempotenttir.
      const key = `${purchase.id ?? token}`;
      if (verifyingRef.current.has(key)) return;
      verifyingRef.current.add(key);

      setVerifyingCode(code);
      setBuyingCode(null);
      let verified = false;
      try {
        if (isIOS) {
          await verifyAppleVipPurchase({
            productId,
            purchaseToken: token,
            transactionId: purchase.transactionId ?? purchase.id ?? null,
            originalTransactionId: purchase.originalTransactionIdentifierIOS ?? null,
            environment: purchase.environmentIOS ?? null,
            appAccountToken: purchase.appAccountToken ?? null,
          });
        } else {
          await verifyGoogleVipPurchase({ productId, purchaseToken: token });
        }
        verified = true;
      } catch (err) {
        // Doğrulanamayan işlem kapatılmaz; mağaza otomatik iade eder.
        setError(isNotConfigured(err) ? 'notConfigured' : 'verify');
        trackAction('vip_purchase_failed', {
          planCode: code,
          reason: isNotConfigured(err) ? 'not_configured' : 'server_verify',
        });
      } finally {
        verifyingRef.current.delete(key);
        setVerifyingCode(null);
      }
      if (!verified) return;
      // Sunucu VIP'i açtı; ekran durumu mağaza kapanışını beklemeden tazelenir.
      setError(null);
      trackAction('vip_purchase_completed', { planCode: code, platform: Platform.OS });
      onVerifiedRef.current?.();
      try {
        // Yalnızca sunucu 2xx döndükten sonra işlem tamamlanır. Kapanış
        // başarısız olsa da mağaza işlemi sonraki açılışta yeniden iletir.
        await iap.finishTransaction({ purchase, isConsumable: false });
      } catch {
        // Doğrulama tamamlandı; kapanış hatası kullanıcıya hata olarak gösterilmez.
      }
    },
    [isIOS, productIdToCode]
  );

  const { connected, subscriptions, fetchProducts, requestPurchase } = useStoreIAP({
    onPurchaseSuccess: (purchase: any) => {
      void handlePurchase(purchase);
    },
    onPurchaseError: (purchaseError: any) => {
      setBuyingCode(null);
      if (purchaseError?.code === ErrorCode.UserCancelled) {
        setError('cancelled');
        trackAction('vip_purchase_cancelled', { platform: Platform.OS });
        return;
      }
      if (purchaseError?.code === ErrorCode.PurchaseInProgress) return;
      setError('failed');
      trackAction('vip_purchase_failed', {
        reason: 'store_error',
        code: typeof purchaseError?.code === 'string' ? purchaseError.code : null,
        platform: Platform.OS,
      });
    },
  });

  useEffect(() => {
    if (!supported || !connected || skus.length === 0) return;
    void fetchProducts({ skus, type: 'subs' }).catch(() => {
      // Ürünler mağazada yayında değilse fiyatlar DB'den gösterilir.
    });
  }, [supported, connected, skus, fetchProducts]);

  // Mağaza fiyatları türetilmiş durumdur; effect + setState gerektirmez.
  const priceByCode = useMemo<Record<string, StorePrice>>(() => {
    const next: Record<string, StorePrice> = {};
    for (const item of supported ? (subscriptions as any[]) : []) {
      const code = productIdToCode.get(item.id);
      if (!code) continue;
      const offer = isAndroid
        ? (item.subscriptionOffers ?? []).find((entry: any) => Boolean(entry?.offerTokenAndroid))
        : null;
      next[code] = {
        displayPrice: offer?.displayPrice ?? item.displayPrice,
        currency: item.currency ?? offer?.currency ?? '',
        productId: item.id,
        offerToken: offer?.offerTokenAndroid ?? null,
      };
    }
    return next;
  }, [subscriptions, supported, isAndroid, productIdToCode]);

  const buy = useCallback(
    (code: string, source?: string) => {
      if (!supported) {
        setError('storeUnavailable');
        trackAction('vip_checkout_unavailable', {
          planCode: code,
          reason: 'store_unavailable',
          source: source ?? null,
        });
        return;
      }
      const entry = priceByCode[code];
      const product = products.find((item) => item.code === code);
      const productId = entry?.productId ?? (isIOS ? product?.appleProductId : product?.googleProductId);
      if (!productId) {
        setError('storeUnavailable');
        trackAction('vip_checkout_unavailable', {
          planCode: code,
          reason: 'product_not_listed',
          source: source ?? null,
        });
        return;
      }
      setError(null);
      setLastRestoreCount(null);
      setBuyingCode(code);
      trackAction('vip_purchase_tapped', {
        planCode: code,
        platform: Platform.OS,
        price: entry?.displayPrice ?? null,
        source: source ?? null,
      });

      const request = isIOS
        ? { apple: { sku: productId, ...(accountId ? { appAccountToken: accountId } : {}) } }
        : {
            google: {
              skus: [productId],
              ...(obfuscatedAccountId ? { obfuscatedAccountId } : {}),
              ...(entry?.offerToken
                ? { subscriptionOffers: [{ sku: productId, offerToken: entry.offerToken }] }
                : {}),
            },
          };

      void requestPurchase({ request, type: 'subs' }).catch(() => {
        setError('failed');
        setBuyingCode(null);
        trackAction('vip_purchase_failed', {
          planCode: code,
          reason: 'request_rejected',
          platform: Platform.OS,
        });
      });
    },
    [supported, priceByCode, products, isIOS, requestPurchase, accountId, obfuscatedAccountId]
  );

  const restore = useCallback(async () => {
    if (!supported) {
      setError('storeUnavailable');
      return;
    }
    setRestoring(true);
    setError(null);
    setLastRestoreCount(null);
    try {
      try {
        await iap.restorePurchases();
      } catch {
        // Android'de restorePurchases yok sayılabilir; mevcut satın alımlar sorgulanır.
      }
      const purchases = ((await iap.getAvailablePurchases()) ?? []) as any[];
      let restored = 0;
      for (const purchase of purchases) {
        const token = typeof purchase?.purchaseToken === 'string' ? purchase.purchaseToken : '';
        const productId = typeof purchase?.productId === 'string' ? purchase.productId : '';
        if (!token || !productIdToCode.has(productId)) continue;
        try {
          if (isIOS) {
            await verifyAppleVipPurchase({
              productId,
              purchaseToken: token,
              transactionId: purchase.transactionId ?? purchase.id ?? null,
              originalTransactionId: purchase.originalTransactionIdentifierIOS ?? null,
              environment: purchase.environmentIOS ?? null,
              appAccountToken: purchase.appAccountToken ?? null,
            });
          } else {
            await verifyGoogleVipPurchase({ productId, purchaseToken: token });
          }
          try {
            await iap.finishTransaction({ purchase, isConsumable: false });
          } catch {
            // Doğrulama tamamlandı; kapanış hatası geri yüklemeyi düşürmez.
          }
          restored += 1;
        } catch {
          // Tek bir kalemin başarısızlığı diğerlerini durdurmaz.
        }
      }
      setLastRestoreCount(restored);
      if (restored > 0) onVerifiedRef.current?.();
    } catch {
      setError('verify');
    } finally {
      setRestoring(false);
    }
  }, [supported, isIOS, productIdToCode]);

  const available = supported && connected && Object.keys(priceByCode).length > 0;

  return {
    available,
    supported,
    connected,
    buyingCode,
    verifyingCode,
    restoring,
    error,
    lastRestoreCount,
    priceByCode,
    buy,
    restore,
  };
}

export type VipStorePrice = StorePrice;
