import { DataError, toDataError } from '@/services/dataErrors';
import { mediaApiFetch } from '@/services/apiClient';
import { supabase } from '@/services/supabase';
import type { TranslationKey } from '@/i18n';
import {
  mapCallChargeSummary,
  mapEarningsOverview,
  mapEarningsTransaction,
  mapEarningsWallet,
  mapFinanceNotification,
  mapCryptoPayoutStatus,
  mapKycDocument,
  mapKycVerification,
  mapPayoutMethod,
  mapWithdrawal,
  mapWithdrawalEvent,
  type CallChargeSummary,
  type CryptoAsset,
  type CryptoNetwork,
  type CryptoPayoutStatus,
  type CryptoPayoutStatusRow,
  type EarningsLedgerRow,
  type EarningsOverview,
  type EarningsOverviewRow,
  type EarningsReceivable,
  type EarningsTransaction,
  type EarningsWallet,
  type EarningsWalletRow,
  type FinanceNotification,
  type FinanceNotificationRow,
  type KycDocument,
  type KycDocumentRow,
  type KycVerification,
  type KycVerificationRow,
  type PayoutMethod,
  type PayoutMethodKind,
  type PayoutMethodRow,
  type Withdrawal,
  type WithdrawalEvent,
  type WithdrawalEventRow,
  type WithdrawalRow,
} from './types';
import { cryptoClientPlatform } from './crypto';

const RPC_ERROR_KEYS: Record<string, TranslationKey> = {
  not_authenticated: 'errors.sessionRequired',
  forbidden: 'errors.sessionRequired',
  kyc_required: 'earnings.errors.kycRequired',
  payout_provider_not_configured: 'earnings.errors.providerNotConfigured',
  below_minimum_withdrawal: 'earnings.errors.belowMinimum',
  above_maximum_withdrawal: 'earnings.errors.aboveMaximum',
  insufficient_earnings: 'earnings.errors.insufficient',
  earnings_receivable: 'earnings.errors.receivable',
  withdrawal_already_open: 'earnings.errors.withdrawalOpen',
  payout_method_not_found: 'earnings.errors.methodNotFound',
  invalid_iban: 'earnings.errors.invalidIban',
  invalid_account_number: 'earnings.errors.invalidAccount',
  invalid_payout_method: 'earnings.errors.invalidMethod',
  invalid_account_holder: 'earnings.errors.invalidHolder',
  invalid_bank_name: 'earnings.errors.invalidBank',
  invalid_bank_country: 'earnings.errors.invalidCountry',
  invalid_bank_address: 'earnings.errors.invalidAddress',
  invalid_client_reference: 'errors.unknown',
  kyc_already_pending: 'earnings.kyc.alreadyPending',
  kyc_already_verified: 'earnings.kyc.alreadyVerified',
  kyc_documents_required: 'earnings.kyc.documentsRequired',
  gender_required: 'verification.genderRequiredError',
  invalid_gender: 'verification.genderRequiredError',
  withdrawal_not_found: 'earnings.errors.withdrawalNotFound',
  withdrawal_not_cancellable: 'earnings.errors.notCancellable',
  crypto_payouts_disabled: 'earnings.methods.cryptoDisabled',
  crypto_country_not_supported: 'earnings.methods.cryptoCountryBlocked',
  crypto_platform_not_supported: 'earnings.methods.cryptoPlatformBlocked',
  invalid_crypto_asset: 'earnings.methods.errInvalidAsset',
  invalid_crypto_network: 'earnings.methods.errInvalidNetwork',
  invalid_crypto_address: 'earnings.methods.errInvalidAddress',
  crypto_address_confirm_required: 'earnings.methods.errConfirmMismatch',
  payout_method_in_use: 'earnings.methods.errMethodInUse',
  invalid_payout_details: 'earnings.methods.errInvalidDetails',
  invalid_payout_note: 'earnings.methods.errInvalidNote',
};

function rpcError(error: { message?: string; code?: string }, fallback: TranslationKey): DataError {
  const key = RPC_ERROR_KEYS[(error.message ?? '').toLowerCase()];
  return new DataError(key ?? fallback, error.code, error);
}

async function requireUserId(): Promise<string> {
  // Yerel oturum okuması: getUser her çağrıda ağ doğrulaması yapar; cüzdan
  // açılışında paralel istekler auth kilidinde bekleyebilir. Yetki sunucuda
  // RLS ile denetlenir.
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();
  if (error || !session?.user) throw new DataError('errors.sessionRequired');
  return session.user.id;
}

export async function fetchEarningsWallet(): Promise<EarningsWallet> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('earnings_wallets')
    .select('user_id, currency, pending_minor, available_minor, withdrawn_minor, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw toDataError(error, 'errors.loadFailed');
  if (!data) throw new DataError('errors.loadFailed');
  return mapEarningsWallet(data as EarningsWalletRow);
}

export async function fetchEarningsOverview(): Promise<EarningsOverview> {
  await requireUserId();
  // Koşullar sağlandıysa ($20 + 1 hafta üyelik) bekleyen kazançları çekilebilir
  // bakiyeye geçir; bu idempotent bir çağrıdır ve koşullar yoksa hiçbir şey yapmaz.
  // Hata olsa bile özet yine okunur.
  await supabase.rpc('release_my_earnings').then(
    () => undefined,
    () => undefined
  );
  const { data, error } = await supabase.rpc('get_earnings_overview');
  if (error) throw rpcError(error, 'errors.loadFailed');
  if (!data) throw new DataError('errors.loadFailed');
  return mapEarningsOverview(data as EarningsOverviewRow);
}

interface EarningsReceivableRow {
  receivable_minor?: number | string | null;
  currency?: string | null;
  events?: {
    created_at?: string | null;
    coins?: number | string | null;
    amount_minor?: number | string | null;
    currency?: string | null;
    caller_id?: string | null;
  }[] | null;
}

/** İade edilen coin yüklemelerinden doğan borç; çekim bu borç kapanmadan engellenir. */
export async function fetchEarningsReceivable(): Promise<EarningsReceivable> {
  await requireUserId();
  const { data, error } = await supabase.rpc('my_earnings_receivable');
  if (error) throw rpcError(error, 'errors.loadFailed');
  const row = (data ?? {}) as EarningsReceivableRow;
  return {
    receivableMinor: Number(row.receivable_minor ?? 0) || 0,
    currency: row.currency ?? 'USD',
    events: (row.events ?? []).map((event) => ({
      createdAt: event.created_at ?? '',
      coins: Number(event.coins ?? 0) || 0,
      amountMinor: Number(event.amount_minor ?? 0) || 0,
      currency: event.currency ?? 'USD',
      callerId: event.caller_id ?? null,
    })),
  };
}

export async function fetchEarningsTransactions(limit = 30): Promise<EarningsTransaction[]> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('earnings_ledger')
    .select(
      'id, entry_type, call_charge_id, live_gift_transaction_id, gross_coins, commission_coins, net_coins, commission_rate_bps, usd_per_coin_micros, gross_minor, commission_minor, net_minor, status, created_at'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as EarningsLedgerRow[]).map(mapEarningsTransaction);
}

export interface EarningDetail {
  earning: EarningsTransaction;
  charge: CallChargeSummary | null;
}

export async function fetchEarningDetail(earningId: string): Promise<EarningDetail> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('earnings_ledger')
    .select(
      'id, entry_type, call_charge_id, live_gift_transaction_id, gross_coins, commission_coins, net_coins, commission_rate_bps, usd_per_coin_micros, gross_minor, commission_minor, net_minor, status, created_at'
    )
    .eq('id', earningId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw toDataError(error, 'errors.loadFailed');
  if (!data) throw new DataError('errors.loadFailed');

  const earning = mapEarningsTransaction(data as EarningsLedgerRow);
  let charge: CallChargeSummary | null = null;
  if (earning.callChargeId) {
    const { data: chargeData, error: chargeError } = await supabase
      .from('call_charges')
      .select('id, billed_seconds, price_per_minute, charged_coins, created_at')
      .eq('id', earning.callChargeId)
      .maybeSingle();
    if (chargeError) throw toDataError(chargeError, 'errors.loadFailed');
    if (chargeData) charge = mapCallChargeSummary(chargeData);
  }
  return { earning, charge };
}

export async function releaseMyEarnings(): Promise<number> {
  await requireUserId();
  const { data, error } = await supabase.rpc('release_my_earnings');
  if (error) throw rpcError(error, 'errors.unknown');
  return Number(data ?? 0);
}

// --- payout methods --------------------------------------------------------

export async function fetchPayoutMethods(): Promise<PayoutMethod[]> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('payout_methods')
    .select(
      'id, method, account_holder, bank_name, iban, account_number, bank_country, bank_address, currency, is_default, created_at, asset, network, address, address_last4, confirmed_at, payout_details, note'
    )
    .eq('user_id', userId)
    .eq('active', true)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as PayoutMethodRow[]).map(mapPayoutMethod);
}

export interface PayoutMethodInput {
  id?: string;
  method: PayoutMethodKind;
  accountHolder: string;
  bankName: string;
  iban?: string;
  accountNumber?: string;
  bankCountry: string;
  bankAddress?: string;
  isDefault: boolean;
  /** Yalnızca method === 'crypto' için anlamlı; kazanç birimi hâlâ USD'dir. */
  asset?: CryptoAsset | null;
  network?: CryptoNetwork | null;
  address?: string | null;
  /** Kullanıcının adresin son 6 karakterini yeniden yazdığı doğrulama alanı. */
  addressConfirm?: string | null;
  /** Yalnızca method === 'custom' için: kullanıcının serbestçe yazdığı ödeme bilgisi. */
  payoutDetails?: string | null;
  /** Banka/IBAN gibi yöntemlerde isteğe bağlı kısa not. */
  note?: string | null;
}

export async function savePayoutMethod(input: PayoutMethodInput): Promise<PayoutMethod> {
  await requireUserId();
  const { data, error } = await supabase.rpc('upsert_payout_method', {
    p_id: input.id ?? null,
    p_method: input.method,
    p_account_holder: input.accountHolder,
    p_bank_name: input.bankName,
    p_iban: input.method === 'iban' ? (input.iban ?? null) : null,
    p_account_number: input.method === 'local_transfer' ? (input.accountNumber ?? null) : null,
    p_bank_country: input.bankCountry,
    p_bank_address: input.bankAddress ?? null,
    p_is_default: input.isDefault,
    p_asset: input.method === 'crypto' ? (input.asset ?? null) : null,
    p_network: input.method === 'crypto' ? (input.network ?? null) : null,
    p_address: input.method === 'crypto' ? (input.address ?? null) : null,
    p_address_confirm: input.method === 'crypto' ? (input.addressConfirm ?? null) : null,
    // Cihaz bazlı acil kapı yalnızca yeni kaydı ilgilendirir.
    p_platform: input.method === 'crypto' ? cryptoClientPlatform() || null : null,
    p_payout_details: input.method === 'custom' ? (input.payoutDetails ?? null) : null,
    p_note: input.method === 'crypto' ? null : (input.note ?? null),
  });
  if (error) throw rpcError(error, 'errors.saveFailed');
  return mapPayoutMethod(data as PayoutMethodRow);
}

export async function removePayoutMethod(id: string): Promise<void> {
  await requireUserId();
  const { error } = await supabase.rpc('remove_payout_method', { p_id: id });
  if (error) throw rpcError(error, 'errors.saveFailed');
}

/**
 * Kripto varış adresi sunucusunun kullanılabilirliği — ülke dahil kararı
 * veritabanı verir, istemci yalnızca uygular. Hata durumunda "kapalı" kabul
 * edilir: özellik sessizce kapanır, kullanıcı yanlış bir forma düşmez.
 * `country` verilirse kapı o ülkeye göre hesaplanır (ajans profillerinde
 * varış ülkesi, oturum sahibinin ikametinden farklı olabilir).
 */
export async function fetchCryptoPayoutStatus(
  country?: string | null,
  platform?: string | null
): Promise<CryptoPayoutStatus> {
  await requireUserId();
  const { data, error } = await supabase.rpc('crypto_payout_status', {
    p_country: country?.trim() ? country.trim().toUpperCase() : null,
    p_platform: (platform ?? cryptoClientPlatform()) || null,
  });
  if (error || !data) return { available: false, reason: 'disabled', assets: [], networks: [] };
  return mapCryptoPayoutStatus(data as CryptoPayoutStatusRow);
}

// --- KYC -------------------------------------------------------------------

export async function fetchKycVerification(): Promise<KycVerification | null> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('kyc_verifications')
    .select('status, gender, provider, decision_reason, submitted_at, reviewed_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw toDataError(error, 'errors.loadFailed');
  return data ? mapKycVerification(data as KycVerificationRow) : null;
}

export async function fetchKycDocuments(): Promise<KycDocument[]> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('kyc_documents')
    .select('id, kind, mime_type, size_bytes, uploaded_at, storage_path')
    .eq('user_id', userId)
    .order('uploaded_at', { ascending: false });

  if (error) throw toDataError(error, 'errors.loadFailed');
  return (data as KycDocumentRow[]).map(mapKycDocument);
}

export async function submitKycRequest(gender: 'female' | 'male'): Promise<KycVerification> {
  await requireUserId();
  const { data, error } = await supabase.rpc('submit_kyc_request', { p_gender: gender });
  if (error) throw rpcError(error, 'errors.saveFailed');
  return mapKycVerification(data as KycVerificationRow);
}

// --- withdrawals -----------------------------------------------------------

export async function fetchWithdrawals(limit = 50): Promise<Withdrawal[]> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('withdrawal_requests')
    .select(
      'id, user_id, amount_minor, currency, status, payout_method_id, payout_snapshot, provider, provider_reference, failure_reason, requested_at, resolved_at, updated_at'
    )
    .eq('user_id', userId)
    .order('requested_at', { ascending: false })
    .limit(limit);

  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as WithdrawalRow[]).map(mapWithdrawal);
}

export async function fetchWithdrawal(id: string): Promise<Withdrawal> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('withdrawal_requests')
    .select(
      'id, user_id, amount_minor, currency, status, payout_method_id, payout_snapshot, provider, provider_reference, failure_reason, requested_at, resolved_at, updated_at'
    )
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw toDataError(error, 'errors.loadFailed');
  if (!data) throw new DataError('earnings.errors.withdrawalNotFound');
  return mapWithdrawal(data as WithdrawalRow);
}

export async function fetchWithdrawalEvents(withdrawalId: string): Promise<WithdrawalEvent[]> {
  await requireUserId();
  const { data, error } = await supabase
    .from('withdrawal_events')
    .select('id, withdrawal_id, event_type, status, reason, provider_reference, created_at')
    .eq('withdrawal_id', withdrawalId)
    .order('created_at', { ascending: true });

  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as WithdrawalEventRow[]).map(mapWithdrawalEvent);
}

export async function createWithdrawal(
  amountMinor: number,
  payoutMethodId: string,
  clientReference: string
): Promise<Withdrawal> {
  await requireUserId();
  const { data, error } = await supabase.rpc('create_withdrawal_request', {
    p_amount_minor: amountMinor,
    p_payout_method_id: payoutMethodId,
    p_client_reference: clientReference,
  });
  if (error) throw rpcError(error, 'errors.saveFailed');
  return mapWithdrawal(data as WithdrawalRow);
}

export async function cancelWithdrawal(id: string): Promise<Withdrawal> {
  await requireUserId();
  const { data, error } = await supabase.rpc('cancel_withdrawal_request', {
    p_withdrawal_id: id,
  });
  if (error) throw rpcError(error, 'errors.saveFailed');
  return mapWithdrawal(data as WithdrawalRow);
}

// --- notifications ---------------------------------------------------------

export async function fetchFinanceNotifications(limit = 20): Promise<FinanceNotification[]> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('finance_notifications')
    .select('id, kind, payload, read_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as FinanceNotificationRow[]).map(mapFinanceNotification);
}

export async function markFinanceNotificationsRead(id?: string): Promise<number> {
  await requireUserId();
  const { data, error } = await supabase.rpc('mark_finance_notifications_read', {
    p_notification_id: id ?? null,
  });
  if (error) throw rpcError(error, 'errors.unknown');
  return Number(data ?? 0);
}

// --- FX --------------------------------------------------------------------

export interface FxRateInfo {
  quote: string;
  rateMicros: number;
  source: string;
  fetchedAt: string;
}

interface FxRatesResponse {
  configured: boolean;
  base: 'USD';
  rates: { quote: string; rate_micros: number; source: string; fetched_at: string }[];
}

/**
 * Gösterim amaçlı yerel kur. Kur yoksa null döner; tahmini değer üretilmez.
 * Kaynak, Worker'ın servis anahtarıyla okuduğu exchange_rates tablosudur.
 */
export async function fetchExchangeRate(quote: string): Promise<FxRateInfo | null> {
  const response = await mediaApiFetch<FxRatesResponse>(
    `/fx/rates?quote=${encodeURIComponent(quote)}`
  );
  if (!response.configured) return null;
  const match = response.rates.find((rate) => rate.quote === quote);
  if (!match) return null;
  return {
    quote: match.quote,
    rateMicros: match.rate_micros,
    source: match.source,
    fetchedAt: match.fetched_at,
  };
}
