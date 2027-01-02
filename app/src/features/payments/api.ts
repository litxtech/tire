import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  LANGUAGE_MODE_STORAGE_KEY,
  LANGUAGE_STORAGE_KEY,
} from '@/i18n';
import { detectDeviceLanguage } from '@/i18n/languages';
import { mediaApiFetch } from '@/services/apiClient';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { purchaseAppVersion } from './purchaseAppVersion';

export interface PaymentConfig {
  configured: boolean;
  provider: string | null;
  reason: string | null;
  mode?: 'test' | 'live' | null;
  methods?: string[];
  providers?: Record<string, { configured: boolean; mode: 'test' | 'live' | null }>;
}

export type PaymentPlatform = 'ios' | 'android' | 'web';

export interface PurchaseStart {
  paymentId: string;
  status: 'pending' | 'requires_action';
  redirectUrl: string | null;
}

export function currentPaymentPlatform(): PaymentPlatform {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}

export function fetchPaymentConfig(): Promise<PaymentConfig> {
  return mediaApiFetch<PaymentConfig>('/payments/status');
}

/**
 * Ödeme sağlayıcısı bağlanana kadar Worker `payment_not_configured` döner.
 * İstemci hiçbir koşulda coin/bakiye eklemez; yalnızca sunucudaki ödeme kaydını başlatır.
 */
export function startCoinPurchase(
  packageId: string,
  callId?: string | null,
  campaignCode?: string | null
): Promise<PurchaseStart> {
  return mediaApiFetch<PurchaseStart>('/payments/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      packageId,
      platform: currentPaymentPlatform(),
      ...(callId ? { callId } : {}),
      ...(campaignCode ? { campaignCode } : {}),
    }),
  });
}

/**
 * Barındırılan ödeme sayfası uygulama diliyle açılsın. Elle seçilen dil
 * AsyncStorage'da tutulur; yoksa cihaz dili kullanılır.
 */
async function currentCheckoutLocale(): Promise<string | undefined> {
  try {
    const [mode, stored] = await Promise.all([
      AsyncStorage.getItem(LANGUAGE_MODE_STORAGE_KEY),
      AsyncStorage.getItem(LANGUAGE_STORAGE_KEY),
    ]);
    if (mode === 'manual' && stored) return stored;
  } catch {
    // Depolama okunamazsa cihaz diline düşülür.
  }
  return detectDeviceLanguage();
}

/**
 * Merkezi sağlayıcı akışı (UTOPAY test). Paket fiyatı sunucuda okunur;
 * istemci tutar veya coin göndermez.
 */
export function startCoinCharge(
  packageId: string,
  callId?: string | null,
  campaignCode?: string | null
): Promise<PurchaseStart> {
  const appVersion = purchaseAppVersion();
  return currentCheckoutLocale().then((locale) =>
    mediaApiFetch<PurchaseStart>('/payments/charge', {
      method: 'POST',
      timeoutMs: 45_000,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        packageId,
        method: 'card',
        ...(locale ? { locale } : {}),
        ...(callId ? { callId } : {}),
        ...(campaignCode ? { campaignCode } : {}),
        ...(appVersion ? { appVersion } : {}),
      }),
    })
  );
}

export interface SellerOrderPaymentStart {
  paymentId: string;
  status: 'pending' | 'requires_action';
  redirectUrl: string | null;
  provider: string;
  mode: 'test' | 'live';
  test: boolean;
  orderId: string;
  orderNo: string;
}

/**
 * Sohbetteki Fastcoin siparişi için otomatik ödeme bağlantısını üretir
 * (kart/kripto). Tutar ve coin sunucuda siparişten okunur; aynı sipariş için
 * açık bir bağlantı varsa yenisi açılmaz, mevcut bağlantı döner.
 */
export function startSellerOrderPayment(orderId: string): Promise<SellerOrderPaymentStart> {
  return currentCheckoutLocale().then((locale) =>
    mediaApiFetch<SellerOrderPaymentStart>('/payments/seller-order', {
      method: 'POST',
      timeoutMs: 45_000,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orderId, ...(locale ? { locale } : {}) }),
    })
  );
}

export interface PaymentOrderStatus {
  paymentId: string;
  status: 'pending' | 'requires_action' | 'paid' | 'failed' | 'cancelled' | 'refunded';
  provider: string;
  mode: 'test' | 'live';
  test: boolean;
  amountMinor: number;
  currency: string;
  coins: number;
  testCreditedCoins: number;
  creditMode: 'real' | 'test_simulated' | null;
  checkoutUrl: string | null;
  paidAt: string | null;
  expiresAt: string | null;
}

/**
 * Sunucudaki ödeme kaydını döner. `refresh=1` iken sağlayıcıdan da doğrular;
 * başarı mesajı yalnızca bu yanıt `paid` olduğunda gösterilir.
 */
export function fetchPaymentOrderStatus(
  paymentId: string,
  refresh = true,
): Promise<PaymentOrderStatus> {
  const suffix = refresh ? '&refresh=1' : '';
  return mediaApiFetch<PaymentOrderStatus>(
    `/payments/order-status?id=${encodeURIComponent(paymentId)}${suffix}`,
    { timeoutMs: refresh ? 20_000 : 8_000 },
  );
}

export interface CoinPurchaseVerification {
  ok: boolean;
  packageId: string;
  coins: number;
  paymentId: string;
}

/**
 * App Store işlem JWS'ini Worker üzerinde doğrular. Worker, işlemi Apple
 * StoreKit Sunucu API'siyle kontrol eder, ödeme kaydını oluşturur ve coinleri
 * tek seferlik (idempotent) olarak ekler.
 */
export function verifyAppleCoinPurchase(input: {
  productId: string;
  purchaseToken: string;
  transactionId?: string | null;
  environment?: string | null;
  callId?: string | null;
  campaignCode?: string | null;
}): Promise<CoinPurchaseVerification> {
  const appVersion = purchaseAppVersion();
  return mediaApiFetch<CoinPurchaseVerification>('/payments/apple/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...input,
      ...(appVersion ? { appVersion } : {}),
    }),
  });
}

export type PurchaseStatus = 'paid' | 'refunded';

/**
 * Kullanıcının tamamlanmış coin paketi alımları. Ödeme kaydı paket adı, tutar
 * ve coin değerlerini satın alma anında dondurduğu için destek talebine bu
 * değerler aktarılır; RLS yalnızca kendi kayıtlarını döndürür.
 */
export interface MyPurchase {
  id: string;
  packageName: string;
  packageCode: string;
  amountMinor: number;
  currency: 'USD';
  totalCoins: number;
  status: PurchaseStatus;
  paidAt: string | null;
  createdAt: string;
}

interface RawPurchaseRow {
  id: string;
  status: PurchaseStatus;
  amount_minor: number;
  currency: 'USD';
  total_coins: number;
  paid_at: string | null;
  created_at: string;
  coin_packages:
    | { name: string | null; code: string | null }
    | { name: string | null; code: string | null }[]
    | null;
}

export async function fetchMyPurchases(limit = 20): Promise<MyPurchase[]> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) throw new DataError('errors.sessionRequired');

  const { data, error } = await supabase
    .from('payments')
    .select(
      'id, status, amount_minor, currency, total_coins, paid_at, created_at, coin_packages(name, code)'
    )
    .eq('user_id', user.id)
    .in('status', ['paid', 'refunded'])
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as unknown as RawPurchaseRow[]).map((row) => {
    const pkg = Array.isArray(row.coin_packages)
      ? row.coin_packages[0] ?? null
      : row.coin_packages;
    return {
      id: row.id,
      packageName: pkg?.name ?? pkg?.code ?? '',
      packageCode: pkg?.code ?? '',
      amountMinor: row.amount_minor,
      currency: row.currency,
      totalCoins: row.total_coins,
      status: row.status,
      paidAt: row.paid_at,
      createdAt: row.created_at,
    };
  });
}
