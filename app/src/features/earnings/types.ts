export type EarningsEntryType =
  | 'call_earning'
  | 'adjustment'
  | 'reversal'
  | 'gift_earning'
  | 'welcome_bonus';
export type EarningsStatus =
  | 'not_applicable'
  | 'pending_configuration'
  | 'pending'
  | 'available'
  | 'paid'
  | 'reversed';

export type KycStatus = 'required' | 'pending' | 'verified' | 'rejected' | 'resubmission_required';

export type WithdrawalStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'processing'
  | 'completed'
  | 'rejected'
  | 'failed'
  | 'cancelled';

export type PayoutMethodKind = 'iban' | 'local_transfer' | 'crypto' | 'custom';

/** Kripto varışında seçilebilen stablecoin'lar. Kazanç birimi hâlâ USD'dir. */
export type CryptoAsset = 'usdt' | 'usdc';
/** Desteklenen zincirler. TRON = TRC-20, Ethereum = ERC-20, Polygon = USDT/USDC (PoS). */
export type CryptoNetwork = 'tron' | 'ethereum' | 'polygon';

export interface EarningsWallet {
  userId: string;
  currency: 'USD';
  pendingMinor: number;
  availableMinor: number;
  withdrawnMinor: number;
  updatedAt: string;
}

export interface EarningsReceivableEvent {
  createdAt: string;
  coins: number;
  amountMinor: number;
  currency: string;
  callerId: string | null;
}

/** İade edilen coin yüklemelerinden doğan ve kazançlardan mahsup edilecek borç. */
export interface EarningsReceivable {
  receivableMinor: number;
  currency: string;
  events: EarningsReceivableEvent[];
}

export interface EarningsTransaction {
  id: string;
  entryType: EarningsEntryType;
  callChargeId: string | null;
  /** Canlı yayın hediyesinden doğan kazancın `gift_transactions` kaydı. */
  liveGiftTransactionId: string | null;
  grossCoins: number;
  commissionCoins: number;
  netCoins: number;
  commissionRateBps: number | null;
  usdPerCoinMicros: number | null;
  grossMinor: number | null;
  commissionMinor: number | null;
  netMinor: number | null;
  status: EarningsStatus;
  createdAt: string;
}

export type WithdrawalEligibilityState =
  | 'eligible'
  | 'open_request'
  | 'below_minimum'
  | 'membership_required'
  | 'awaiting_release'
  | 'kyc_required'
  | 'payout_method_required'
  | 'provider_unavailable';

/** Sunucunun hesapladığı çekim uygunluğu; istemci eşik/uygunluk türetmez. */
export interface WithdrawalEligibility {
  state: WithdrawalEligibilityState;
  /** Hâlâ platformda duran toplam kazanç (çekilebilir + bekleyen + işlemde). */
  balanceMinor: number;
  availableMinor: number;
  minMinor: number;
  remainingToMinMinor: number;
  membershipDays: number;
  membershipDaysRequired: number;
  membershipDaysLeft: number;
  hasOpenWithdrawal: boolean;
  hasPayoutMethod: boolean;
  kycVerified: boolean;
  payoutProviderConfigured: boolean;
}

export interface EarningsOverview {
  wallet: {
    pendingMinor: number;
    availableMinor: number;
    inTransactionMinor: number;
    withdrawnMinor: number;
    currency: 'USD';
  };
  eligibility: WithdrawalEligibility;
  totals: {
    grossMinor: number;
    commissionMinor: number;
    netMinor: number;
    entryCount: number;
    pendingConfigurationEntries: number;
  };
  calls: {
    chargedCalls: number;
    totalBilledSeconds: number;
    avgBilledSeconds: number;
  };
  stats: {
    todayMinor: number;
    weekMinor: number;
    monthMinor: number;
  };
  withdrawal: {
    minMinor: number;
    maxMinor: number | null;
    holdHours: number | null;
    payoutProviderConfigured: boolean;
    payoutCadence: 'weekly' | 'monthly';
    payoutWeekday: number;
    payoutBatchDay: number;
    nextPayoutDate: string;
  };
  kycStatus: KycStatus;
  countryCode: string | null;
  unreadNotifications: number;
}

export interface PayoutSnapshot {
  method: PayoutMethodKind;
  account_holder: string;
  bank_name: string | null;
  bank_country: string;
  currency: 'USD';
  iban_masked: string | null;
  account_last4: string | null;
  /** Yalnızca crypto varışlarında dolar; talep anındaki hedef dondurulur. */
  asset?: CryptoAsset | null;
  network?: CryptoNetwork | null;
  address?: string | null;
  address_masked?: string | null;
  address_last4?: string | null;
  /** Serbest yazılan ödeme bilgisi (method='custom') talep anındaki hali. */
  payout_details?: string | null;
  /** Kullanıcının ödeme bilgisiyle birlikte bıraktığı not (talep anındaki hali). */
  note?: string | null;
}

export interface Withdrawal {
  id: string;
  userId: string;
  amountMinor: number;
  currency: 'USD';
  status: WithdrawalStatus;
  payoutMethodId: string;
  payoutSnapshot: PayoutSnapshot;
  provider: string | null;
  providerReference: string | null;
  failureReason: string | null;
  requestedAt: string;
  resolvedAt: string | null;
  updatedAt: string;
}

export interface WithdrawalEvent {
  id: string;
  withdrawalId: string;
  eventType: string;
  status: WithdrawalStatus | null;
  reason: string | null;
  providerReference: string | null;
  createdAt: string;
}

export interface PayoutMethod {
  id: string;
  method: PayoutMethodKind;
  accountHolder: string;
  bankName: string | null;
  iban: string | null;
  accountNumber: string | null;
  bankCountry: string;
  bankAddress: string | null;
  currency: 'USD';
  isDefault: boolean;
  createdAt: string;
  /** Kripto varış adresi. Kazanç birimi değişmez; yalnız hedef bildirir. */
  asset: CryptoAsset | null;
  network: CryptoNetwork | null;
  address: string | null;
  addressLast4: string | null;
  confirmedAt: string | null;
  /** Serbest yazılan ödeme bilgisi; yalnızca method='custom' satırlarında doludur. */
  payoutDetails: string | null;
  /** Kullanıcının ödeme bilgisiyle birlikte bıraktığı isteğe bağlı not. */
  note: string | null;
}

export interface KycVerification {
  status: KycStatus;
  gender: 'female' | 'male' | null;
  provider: string | null;
  decisionReason: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
}

export type KycDocumentKind = 'id_front' | 'id_back' | 'selfie';

export interface KycDocument {
  id: string;
  kind: KycDocumentKind;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  /** Özel `kyc-documents` kovasındaki yol; imzalı önizleme bağlantısı için. */
  storagePath: string;
}

export interface KycDocumentRow {
  id: string;
  kind: KycDocumentKind;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
  storage_path: string;
}

export interface FinanceNotification {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface CallChargeSummary {
  id: string;
  billedSeconds: number;
  pricePerMinute: number;
  chargedCoins: number;
  createdAt: string;
}

// --- row types -------------------------------------------------------------

export interface EarningsWalletRow {
  user_id: string;
  currency: 'USD';
  pending_minor: number;
  available_minor: number;
  withdrawn_minor: number;
  updated_at: string;
}

export interface EarningsLedgerRow {
  id: string;
  entry_type: EarningsEntryType;
  call_charge_id: string | null;
  live_gift_transaction_id?: string | null;
  gross_coins: number;
  commission_coins: number;
  net_coins: number;
  commission_rate_bps: number | null;
  usd_per_coin_micros: number | null;
  gross_minor: number | null;
  commission_minor: number | null;
  net_minor: number | null;
  status: EarningsStatus;
  created_at: string;
}

export interface EarningsOverviewRow {
  wallet: {
    pending_minor: number;
    available_minor: number;
    in_transaction_minor: number;
    withdrawn_minor: number;
    currency: 'USD';
  };
  totals: {
    gross_minor: number;
    commission_minor: number;
    net_minor: number;
    entry_count: number;
    pending_configuration_entries: number;
  };
  calls: {
    charged_calls: number;
    total_billed_seconds: number;
    avg_billed_seconds: number;
  };
  stats: { today_minor: number; week_minor: number; month_minor: number };
  eligibility: {
    state: WithdrawalEligibilityState;
    balance_minor: number;
    available_minor: number;
    min_minor: number;
    remaining_to_min_minor: number;
    membership_days: number;
    membership_days_required: number;
    membership_days_left: number;
    has_open_withdrawal: boolean;
    has_payout_method: boolean;
    kyc_verified: boolean;
    payout_provider_configured: boolean;
  };
  withdrawal: {
    min_minor: number;
    max_minor: number | null;
    hold_hours: number | null;
    payout_provider_configured: boolean;
    payout_cadence: 'weekly' | 'monthly';
    payout_weekday: number;
    payout_batch_day: number;
    next_payout_date: string;
  };
  kyc_status: KycStatus;
  country_code: string | null;
  unread_notifications: number;
}

export interface WithdrawalRow {
  id: string;
  user_id: string;
  amount_minor: number;
  currency: 'USD';
  status: WithdrawalStatus;
  payout_method_id: string;
  payout_snapshot: PayoutSnapshot;
  provider: string | null;
  provider_reference: string | null;
  failure_reason: string | null;
  requested_at: string;
  resolved_at: string | null;
  updated_at: string;
}

export interface WithdrawalEventRow {
  id: string;
  withdrawal_id: string;
  event_type: string;
  status: WithdrawalStatus | null;
  reason: string | null;
  provider_reference: string | null;
  created_at: string;
}

export interface PayoutMethodRow {
  id: string;
  method: PayoutMethodKind;
  account_holder: string;
  bank_name: string | null;
  iban: string | null;
  account_number: string | null;
  bank_country: string;
  bank_address: string | null;
  currency: 'USD';
  is_default: boolean;
  created_at: string;
  asset: CryptoAsset | null;
  network: CryptoNetwork | null;
  address: string | null;
  address_last4: string | null;
  confirmed_at: string | null;
  payout_details?: string | null;
  note?: string | null;
}

/** Kapatmanın kaynağı: anahtar mı, ülke mi, mağaza derlemesi mi. */
export type CryptoPayoutBlock = 'disabled' | 'country_blocked' | 'platform_blocked';

/** `crypto_payout_status` RPC yanıtı — sunucu yönlendirmeli açma/kapama. */
export interface CryptoPayoutStatus {
  available: boolean;
  reason: CryptoPayoutBlock | null;
  assets: CryptoAsset[];
  networks: CryptoNetwork[];
}

export interface CryptoPayoutStatusRow {
  available: boolean;
  reason: CryptoPayoutBlock | null;
  assets: string[];
  networks: string[];
}

export interface KycVerificationRow {
  status: KycStatus;
  gender: 'female' | 'male' | null;
  provider: string | null;
  decision_reason: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
}

export interface FinanceNotificationRow {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

export interface CallChargeSummaryRow {
  id: string;
  billed_seconds: number;
  price_per_minute: number;
  charged_coins: number;
  created_at: string;
}

// --- mappers ---------------------------------------------------------------

export function mapEarningsWallet(row: EarningsWalletRow): EarningsWallet {
  return {
    userId: row.user_id,
    currency: row.currency,
    pendingMinor: row.pending_minor,
    availableMinor: row.available_minor,
    withdrawnMinor: row.withdrawn_minor,
    updatedAt: row.updated_at,
  };
}

export function mapEarningsTransaction(row: EarningsLedgerRow): EarningsTransaction {
  return {
    id: row.id,
    entryType: row.entry_type,
    callChargeId: row.call_charge_id,
    liveGiftTransactionId: row.live_gift_transaction_id ?? null,
    grossCoins: row.gross_coins,
    commissionCoins: row.commission_coins,
    netCoins: row.net_coins,
    commissionRateBps: row.commission_rate_bps,
    usdPerCoinMicros: row.usd_per_coin_micros,
    grossMinor: row.gross_minor,
    commissionMinor: row.commission_minor,
    netMinor: row.net_minor,
    status: row.status,
    createdAt: row.created_at,
  };
}

export function mapEarningsOverview(row: EarningsOverviewRow): EarningsOverview {
  return {
    wallet: {
      pendingMinor: row.wallet.pending_minor,
      availableMinor: row.wallet.available_minor,
      inTransactionMinor: row.wallet.in_transaction_minor,
      withdrawnMinor: row.wallet.withdrawn_minor,
      currency: row.wallet.currency,
    },
    totals: {
      grossMinor: row.totals.gross_minor,
      commissionMinor: row.totals.commission_minor,
      netMinor: row.totals.net_minor,
      entryCount: row.totals.entry_count,
      pendingConfigurationEntries: row.totals.pending_configuration_entries,
    },
    calls: {
      chargedCalls: row.calls.charged_calls,
      totalBilledSeconds: row.calls.total_billed_seconds,
      avgBilledSeconds: row.calls.avg_billed_seconds,
    },
    stats: {
      todayMinor: row.stats.today_minor,
      weekMinor: row.stats.week_minor,
      monthMinor: row.stats.month_minor,
    },
    eligibility: {
      state: row.eligibility?.state ?? 'below_minimum',
      balanceMinor:
        row.eligibility?.balance_minor ??
        row.wallet.available_minor + row.wallet.pending_minor + row.wallet.in_transaction_minor,
      availableMinor: row.eligibility?.available_minor ?? row.wallet.available_minor,
      minMinor: row.eligibility?.min_minor ?? row.withdrawal.min_minor,
      remainingToMinMinor:
        row.eligibility?.remaining_to_min_minor ??
        Math.max(0, row.withdrawal.min_minor - (row.wallet.available_minor + row.wallet.pending_minor)),
      membershipDays: row.eligibility?.membership_days ?? 0,
      membershipDaysRequired: row.eligibility?.membership_days_required ?? 7,
      membershipDaysLeft: row.eligibility?.membership_days_left ?? 0,
      hasOpenWithdrawal: row.eligibility?.has_open_withdrawal ?? false,
      hasPayoutMethod: row.eligibility?.has_payout_method ?? false,
      kycVerified: row.eligibility?.kyc_verified ?? row.kyc_status === 'verified',
      payoutProviderConfigured:
        row.eligibility?.payout_provider_configured ??
        row.withdrawal.payout_provider_configured,
    },
    withdrawal: {
      minMinor: row.withdrawal.min_minor,
      maxMinor: row.withdrawal.max_minor,
      holdHours: row.withdrawal.hold_hours,
      payoutProviderConfigured: row.withdrawal.payout_provider_configured,
      payoutCadence: row.withdrawal.payout_cadence,
      payoutWeekday: row.withdrawal.payout_weekday,
      payoutBatchDay: row.withdrawal.payout_batch_day,
      nextPayoutDate: row.withdrawal.next_payout_date,
    },
    kycStatus: row.kyc_status,
    countryCode: row.country_code,
    unreadNotifications: row.unread_notifications,
  };
}

export function mapWithdrawal(row: WithdrawalRow): Withdrawal {
  return {
    id: row.id,
    userId: row.user_id,
    amountMinor: row.amount_minor,
    currency: row.currency,
    status: row.status,
    payoutMethodId: row.payout_method_id,
    payoutSnapshot: row.payout_snapshot,
    provider: row.provider,
    providerReference: row.provider_reference,
    failureReason: row.failure_reason,
    requestedAt: row.requested_at,
    resolvedAt: row.resolved_at,
    updatedAt: row.updated_at,
  };
}

export function mapWithdrawalEvent(row: WithdrawalEventRow): WithdrawalEvent {
  return {
    id: row.id,
    withdrawalId: row.withdrawal_id,
    eventType: row.event_type,
    status: row.status,
    reason: row.reason,
    providerReference: row.provider_reference,
    createdAt: row.created_at,
  };
}

export function mapPayoutMethod(row: PayoutMethodRow): PayoutMethod {
  return {
    id: row.id,
    method: row.method,
    accountHolder: row.account_holder,
    bankName: row.bank_name,
    iban: row.iban,
    accountNumber: row.account_number,
    bankCountry: row.bank_country,
    bankAddress: row.bank_address,
    currency: row.currency,
    isDefault: row.is_default,
    createdAt: row.created_at,
    asset: row.asset ?? null,
    network: row.network ?? null,
    address: row.address ?? null,
    addressLast4: row.address_last4 ?? null,
    confirmedAt: row.confirmed_at ?? null,
    payoutDetails: row.payout_details ?? null,
    note: row.note ?? null,
  };
}

export function mapCryptoPayoutStatus(row: CryptoPayoutStatusRow): CryptoPayoutStatus {
  return {
    available: Boolean(row.available),
    reason:
      row.reason === 'disabled' ||
      row.reason === 'country_blocked' ||
      row.reason === 'platform_blocked'
        ? row.reason
        : null,
    assets: (row.assets ?? []).filter((a): a is CryptoAsset => a === 'usdt' || a === 'usdc'),
    networks: (row.networks ?? []).filter(
      (n): n is CryptoNetwork => n === 'tron' || n === 'ethereum' || n === 'polygon',
    ),
  };
}

export function mapKycVerification(row: KycVerificationRow): KycVerification {
  return {
    status: row.status,
    gender: row.gender ?? null,
    provider: row.provider,
    decisionReason: row.decision_reason,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at,
  };
}

export function mapKycDocument(row: KycDocumentRow): KycDocument {
  return {
    id: row.id,
    kind: row.kind,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    uploadedAt: row.uploaded_at,
    storagePath: row.storage_path,
  };
}

export function mapFinanceNotification(row: FinanceNotificationRow): FinanceNotification {
  return {
    id: row.id,
    kind: row.kind,
    payload: row.payload,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

export function mapCallChargeSummary(row: CallChargeSummaryRow): CallChargeSummary {
  return {
    id: row.id,
    billedSeconds: row.billed_seconds,
    pricePerMinute: row.price_per_minute,
    chargedCoins: row.charged_coins,
    createdAt: row.created_at,
  };
}
