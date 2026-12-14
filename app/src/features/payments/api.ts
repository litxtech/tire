import { Platform } from 'react-native';
import { mediaApiFetch } from '@/services/apiClient';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';

export interface PaymentConfig {
  configured: boolean;
  provider: string | null;
  reason: string | null;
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
export function startCoinPurchase(packageId: string): Promise<PurchaseStart> {
  return mediaApiFetch<PurchaseStart>('/payments/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ packageId, platform: currentPaymentPlatform() }),
  });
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
}): Promise<CoinPurchaseVerification> {
  return mediaApiFetch<CoinPurchaseVerification>('/payments/apple/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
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
