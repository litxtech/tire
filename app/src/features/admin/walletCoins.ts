import { adminRpc } from './api';
import { fmtDuration, fmtMoney, fmtNumber } from './format';

/**
 * Güncel cüzdan coin sıralaması ve coin kaynağı (provenance) sözleşmesi.
 * Anahtar adları supabase/migrations/20270228590000_wallet_transparency_queries.sql
 * RPC dönüşleriyle birebir aynıdır; ekranlar yalnızca bu tipleri kullanır.
 */

export interface WalletBalanceRow {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  account_status: string | null;
  created_at: string | null;
  last_seen_at: string | null;
  online: boolean;
  total_coins: number;
  purchased_coins: number;
  bonus_coins: number;
  lifetime_spent_coins: number;
  wallet_updated_at: string | null;
  earnings_available_minor: number;
  earnings_pending_minor: number;
  earnings_withdrawn_minor: number;
  earnings_currency: string | null;
  rank: number;
}

export interface WalletBalanceStats {
  total_count: number;
  positive_count: number;
  coins_in_circulation: number;
  purchased_total: number;
  bonus_total: number;
  lifetime_spent_total: number;
  top_balance: number;
}

export interface WalletBalancesData {
  rows: WalletBalanceRow[];
  stats: WalletBalanceStats;
  sort: string;
  limit: number;
  offset: number;
  generated_at: string;
}

export interface WalletBalancesFilters {
  search?: string;
  country?: string;
  status?: string;
  onlyPositive?: boolean;
  sort?: string;
  limit: number;
  offset: number;
}

export const WALLET_SORT_OPTIONS = [
  { value: 'coins_desc', label: 'Coin (çok→az)' },
  { value: 'coins_asc', label: 'Coin (az→çok)' },
  { value: 'purchased_desc', label: 'Satın alınan' },
  { value: 'bonus_desc', label: 'Bonus' },
  { value: 'spent_desc', label: 'Harcanan' },
  { value: 'earnings_desc', label: 'Kazanç' },
  { value: 'recent_desc', label: 'Son güncelleme' },
] as const;

export async function fetchWalletBalances(filters: WalletBalancesFilters): Promise<WalletBalancesData> {
  return adminRpc<WalletBalancesData>('admin_wallet_balances', {
    p_search: filters.search?.trim() || null,
    p_country: filters.country?.trim().toUpperCase() || null,
    p_status: filters.status || null,
    p_only_positive: filters.onlyPositive !== false,
    p_sort: filters.sort || 'coins_desc',
    p_limit: filters.limit,
    p_offset: filters.offset,
  });
}

export interface WalletIdentity {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  language: string | null;
  account_status: string | null;
  created_at: string | null;
}

export interface WalletSummary {
  purchased_coins: number;
  bonus_coins: number;
  total_coins: number;
  lifetime_spent_coins: number;
  updated_at: string | null;
}

export interface EarningsWallet {
  currency: string | null;
  pending_minor: number;
  available_minor: number;
  in_transaction_minor: number;
  withdrawn_minor: number;
  updated_at: string | null;
}

export interface WalletReconciliation {
  ledger_count: number;
  total_in: number;
  total_out: number;
  net: number;
  first_entry_at: string | null;
  last_entry_at: string | null;
  wallet_total: number;
  drift: number;
}

export interface WalletBreakdownRow {
  entry_type: string;
  count: number;
  in_coins: number;
  out_coins: number;
  net_coins: number;
  first_at: string | null;
  last_at: string | null;
}

export interface WalletMovementRow {
  id: string;
  entry_type: string;
  coin_kind: string | null;
  is_income: boolean;
  delta: number;
  balance_before: number | null;
  balance_after: number | null;
  status: string | null;
  created_at: string | null;
  idempotency_key: string | null;
  source: string | null;
  package_code: string | null;
  package_name: string | null;
  package_base_coins: number | null;
  package_bonus_coins: number | null;
  payment_amount_minor: number | null;
  payment_currency: string | null;
  payment_provider: string | null;
  payment_status: string | null;
  payment_paid_at: string | null;
  payment_refunded_minor: number | null;
  payment_id: string | null;
  call_id: string | null;
  call_status: string | null;
  call_duration_seconds: number | null;
  call_billed_seconds: number | null;
  call_charged_coins: number | null;
  call_shortfall_coins: number | null;
  call_price_per_minute: number | null;
  call_charge_id: string | null;
  task_code: string | null;
  task_title: string | null;
  task_earn_role: string | null;
  task_earn_title: string | null;
  task_reward_id: string | null;
  task_earn_reward_id: string | null;
  frame_code: string | null;
  frame_name: string | null;
  frame_rarity: string | null;
  frame_id: string | null;
  gift_name: string | null;
  gift_rarity: string | null;
  gift_quantity: number | null;
  gift_unit_price: number | null;
  gift_total_coins: number | null;
  gift_post_id: string | null;
  gift_call_id: string | null;
  gift_conversation_id: string | null;
  gift_transaction_id: string | null;
  referral_kind: string | null;
  referral_coins: number | null;
  referral_reward_id: string | null;
  photo_price_coins: number | null;
  private_photo_id: string | null;
  voice_unlock_coins: number | null;
  call_voice_unlock_id: string | null;
  voice_unlock_call_id: string | null;
  star_reward_type: string | null;
  star_reward_rank: string | null;
  star_contest_title: string | null;
  adjustment_reason: string | null;
  adjustment_actor_username: string | null;
  counterparty_id: string | null;
  counterparty_username: string | null;
  counterparty_name: string | null;
  counterparty_avatar_url: string | null;
}

export interface WalletEarningRow {
  id: string;
  created_at: string | null;
  entry_type: string | null;
  status: string | null;
  gross_coins: number | null;
  commission_coins: number | null;
  net_coins: number | null;
  gross_minor: number | null;
  commission_minor: number | null;
  net_minor: number | null;
  currency: string | null;
  commission_rate_bps: number | null;
  call_id: string | null;
  billed_seconds: number | null;
  peer_username: string | null;
  peer_name: string | null;
  peer_avatar_url: string | null;
}

export interface WalletCallRow {
  id: string;
  created_at: string | null;
  status: string | null;
  direction: string | null;
  duration_seconds: number | null;
  price_per_minute: number | null;
  billed_seconds: number | null;
  charged_coins: number | null;
  shortfall_coins: number | null;
  earnings_status: string | null;
  peer_username: string | null;
  peer_name: string | null;
  peer_avatar_url: string | null;
}

export interface WalletGiftRow {
  id: string;
  created_at: string | null;
  direction: string | null;
  gift_name: string | null;
  rarity: string | null;
  quantity: number | null;
  unit_price: number | null;
  total_coins: number | null;
  status: string | null;
  target: string | null;
  peer_username: string | null;
  peer_name: string | null;
}

export interface WalletWithdrawalRow {
  id: string;
  requested_at: string | null;
  resolved_at: string | null;
  status: string | null;
  amount_minor: number | null;
  currency: string | null;
  provider: string | null;
  failure_reason: string | null;
}

export interface WalletProvenanceData {
  identity: WalletIdentity;
  wallet: WalletSummary;
  earnings_wallet: EarningsWallet;
  reconciliation: WalletReconciliation;
  breakdown: WalletBreakdownRow[];
  movements: WalletMovementRow[];
  earnings: WalletEarningRow[];
  calls: WalletCallRow[];
  gifts: WalletGiftRow[];
  withdrawals: WalletWithdrawalRow[];
  permissions: { calls: boolean; earnings: boolean };
  filters: { from: string | null; to: string | null };
  limit: number;
  generated_at: string;
}

export interface WalletProvenanceFilters {
  from?: string | null;
  to?: string | null;
  limit?: number;
}

export async function fetchWalletProvenance(
  userId: string,
  filters: WalletProvenanceFilters = {},
): Promise<WalletProvenanceData> {
  return adminRpc<WalletProvenanceData>('admin_wallet_provenance', {
    p_user_id: userId,
    p_from: filters.from ?? null,
    p_to: filters.to ?? null,
    p_limit: filters.limit ?? 300,
  });
}

/** Coin hareketinin kaynağı (ledger payload türü) — admin ekran ve PDF için TR etiket. */
export const WALLET_SOURCE_LABELS: Record<string, string> = {
  coin_purchase: 'Coin paketi',
  refund: 'İade',
  bonus: 'Bonus',
  welcome_bonus: 'Hoş geldin bonusu',
  identity_reward: 'Kimlik doğrulama ödülü',
  avatar_bonus: 'Profil fotoğrafı bonusu',
  referral: 'Davet',
  task_earn: 'Görev kazancı',
  task: 'Görev',
  star: 'Yıldız ödülü',
  call: 'Görüşme',
  voice_unlock: 'Ses açma',
  message_unlock_spend: 'Sohbet açma',
  message_unlock: 'Sohbet açma',
  gift: 'Hediye',
  frame: 'Çerçeve',
  private_photo: 'Özel fotoğraf',
  admin_adjustment: 'Admin düzeltmesi',
};

export function walletSourceLabel(source: string | null | undefined): string {
  if (!source) return '—';
  return WALLET_SOURCE_LABELS[source] ?? source;
}

/** YYYY-MM-DD metnini RPC'nin beklediği zaman damgasına çevirir; geçersizse null. */
export function walletDateInput(text: string, endOfDay = false): string | null {
  const trimmed = text.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const timestamp = new Date(`${trimmed}T${endOfDay ? '23:59:59' : '00:00:00'}.000Z`);
  return Number.isNaN(timestamp.getTime()) ? null : timestamp.toISOString();
}

/** Coin hareketi satırından kaynak bazlı tek satırlık özet (ekran + PDF ortak). */
export function walletMovementDetail(row: WalletMovementRow): string {
  const parts: string[] = [];
  switch (row.source) {
    case 'coin_purchase':
      if (row.package_name || row.package_code) parts.push(row.package_name ?? row.package_code!);
      if (row.package_base_coins != null) parts.push(`Taban ${fmtNumber(row.package_base_coins)}`);
      if (row.package_bonus_coins) parts.push(`Bonus ${fmtNumber(row.package_bonus_coins)}`);
      if (row.payment_amount_minor != null) parts.push(fmtMoney(row.payment_amount_minor, row.payment_currency ?? 'USD'));
      if (row.payment_provider) parts.push(row.payment_provider);
      if (row.payment_refunded_minor) parts.push(`İade ${fmtMoney(row.payment_refunded_minor, row.payment_currency ?? 'USD')}`);
      break;
    case 'refund':
      if (row.payment_amount_minor != null) parts.push(`İade tutarı ${fmtMoney(row.payment_amount_minor, row.payment_currency ?? 'USD')}`);
      if (row.payment_status) parts.push(`Ödeme: ${row.payment_status}`);
      break;
    case 'call':
      if (row.call_duration_seconds != null) parts.push(`Görüşme ${fmtDuration(row.call_duration_seconds)}`);
      if (row.call_billed_seconds != null) parts.push(`Yansıtılan ${fmtDuration(row.call_billed_seconds)}`);
      if (row.call_charged_coins != null) parts.push(`${fmtNumber(row.call_charged_coins)} coin`);
      if (row.call_shortfall_coins) parts.push(`Eksik ${fmtNumber(row.call_shortfall_coins)}`);
      if (row.call_price_per_minute != null) parts.push(`Dk. ${fmtNumber(row.call_price_per_minute)} coin`);
      break;
    case 'voice_unlock':
      if (row.voice_unlock_coins != null) parts.push(`${fmtNumber(row.voice_unlock_coins)} coin ses açma`);
      break;
    case 'message_unlock_spend':
    case 'message_unlock':
      parts.push('İlk mesaj açılışı');
      break;
    case 'private_photo':
      if (row.photo_price_coins != null) parts.push(`${fmtNumber(row.photo_price_coins)} coin fotoğraf`);
      break;
    case 'gift':
      if (row.gift_name) parts.push(`${row.gift_name} ×${fmtNumber(row.gift_quantity ?? 1)}`);
      if (row.gift_unit_price != null) parts.push(`Birim ${fmtNumber(row.gift_unit_price)}`);
      if (row.gift_total_coins != null) parts.push(`Toplam ${fmtNumber(row.gift_total_coins)}`);
      break;
    case 'frame':
      if (row.frame_name || row.frame_code) parts.push(row.frame_name ?? row.frame_code!);
      if (row.frame_rarity) parts.push(row.frame_rarity);
      break;
    case 'task':
      if (row.task_title) parts.push(row.task_title);
      if (row.task_code) parts.push(row.task_code);
      break;
    case 'task_earn':
      if (row.task_earn_title) parts.push(row.task_earn_title);
      if (row.task_earn_role) parts.push(row.task_earn_role);
      break;
    case 'star':
      if (row.star_contest_title) parts.push(row.star_contest_title);
      if (row.star_reward_type) parts.push(row.star_reward_type);
      if (row.star_reward_rank) parts.push(`Sıra ${row.star_reward_rank}`);
      break;
    case 'referral':
      if (row.referral_kind) parts.push(row.referral_kind);
      if (row.referral_coins != null) parts.push(`${fmtNumber(row.referral_coins)} coin`);
      break;
    case 'admin_adjustment':
      if (row.adjustment_reason) parts.push(row.adjustment_reason);
      if (row.adjustment_actor_username) parts.push(`Admin @${row.adjustment_actor_username}`);
      break;
    default:
      break;
  }
  return parts.join(' · ');
}
