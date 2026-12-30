import { rpc } from './rpc';

/**
 * Ban Merkezi ortak tipler ve sunucu çağrıları.
 *
 * Sunucu sözleşmesi: supabase/migrations/20270608000000_ban_center.sql
 *   - admin_list_call_pattern_auto_bans  (users.view) — banlı yayıncılar en üstte
 *   - admin_call_pattern_auto_ban_detail (users.view) — vaka + zincir + dosyalar
 *   - admin_device_auto_ban_detail       (users.view) — cihaz vakası + hesap + dosya
 *   - admin_send_auto_ban_reason         (users.manage) — gerekçeyi kullanıcıya gönder
 * (admin_account_ban_dossier iç kullanımdır; yalnızca detay RPC'leri üzerinden gelir.)
 */

export type BanSource = 'call_pattern' | 'device';

/* ---------------------------------------------------------------- ortak dosya */

export interface BanWallet {
  purchased_coins: number;
  bonus_coins: number;
  spent_coins: number;
  total_coins: number;
  updated_at: string | null;
}

export interface BanCoinLedgerRow {
  id: string;
  created_at: string;
  entry_type: string;
  coin_kind: string | null;
  delta: number;
  balance_after: number;
  status: string;
}

export interface BanEarningsWallet {
  currency: string;
  pending_minor: number;
  available_minor: number;
  withdrawn_minor: number;
  in_transaction_minor: number;
  receivable_minor: number;
  updated_at: string | null;
}

export interface BanEarningsRow {
  id: string;
  created_at: string;
  entry_type: string;
  status: string;
  gross_coins: number | null;
  net_coins: number | null;
  net_minor: number | null;
  currency: string | null;
}

export interface BanCallStats {
  total: number;
  outgoing: number;
  incoming: number;
  completed: number;
  seconds: number;
  coins_spent: number;
}

export interface BanRecentCall {
  id: string;
  created_at: string;
  direction: 'outgoing' | 'incoming';
  status: string;
  end_reason: string | null;
  duration_seconds: number | null;
  price_per_minute: number | null;
  charged_coins: number | null;
  peer_user_id: string | null;
  peer_username: string | null;
  peer_name: string | null;
}

export interface BanDeviceRow {
  stable_hash: string;
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  device_brand: string | null;
  app_version: string | null;
  is_emulator: boolean;
  signup_ip: string | null;
  signup_city: string | null;
  signup_country: string | null;
  first_seen_at: string | null;
  last_seen_at: string | null;
  linked_accounts: number;
}

export interface BanRiskRow {
  id: string;
  created_at: string;
  score: number | null;
  status: string;
  reasons_tr: string[];
  device_model: string | null;
  country: string | null;
  city: string | null;
  note: string | null;
  acted_at: string | null;
  case_kind: string | null;
  case_status: string | null;
  case_title: string | null;
}

export interface BanNoticeRow {
  id: string;
  kind: string;
  created_at: string;
  sent_at: string | null;
  status: string;
  title: string | null;
  body: string | null;
  device_count: number;
}

export interface BanDossier {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  country_code: string | null;
  gender: string | null;
  language: string | null;
  birth_date: string | null;
  price_per_minute: number | null;
  is_publisher: boolean;
  public_id: string | number | null;
  profile_created_at: string | null;
  created_at: string | null;
  last_sign_in_at: string | null;
  email: string | null;
  email_confirmed_at: string | null;
  status: string | null;
  suspension_reason: string | null;
  suspended_until: string | null;
  auth_banned_until: string | null;
  admin_role: string | null;
  kyc_status: string | null;
  age_status: string | null;
  last_seen_at: string | null;
  online: boolean;
  push_device_count: number;
  visibility: { email: boolean; calls: boolean; finance: boolean; earnings: boolean };
  counts: { calls_total: number; reports_against: number; open_reports_against: number };
  wallet?: BanWallet | null;
  recent_coin_ledger?: BanCoinLedgerRow[];
  earnings_wallet?: BanEarningsWallet | null;
  recent_earnings?: BanEarningsRow[];
  call_stats?: BanCallStats;
  recent_calls?: BanRecentCall[];
  device_total: number;
  devices: BanDeviceRow[];
  risk_total: number;
  risk_accounts: BanRiskRow[];
  notices: BanNoticeRow[];
}

/* ------------------------------------------------------- arama kalıbı vakası */

export interface PatternAccount {
  id: string;
  user_id: string;
  username: string | null;
  role: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  country_code: string | null;
  avatar_url: string | null;
  created_at: string | null;
  status: string | null;
  status_before: string | null;
  profile_role: string | null;
  admin_role: string | null;
  email_confirmed_at: string | null;
  kyc_status: string | null;
  age_status: string | null;
  last_seen_at: string | null;
  online: boolean;
  banned_at: string;
  released_at: string | null;
  released_by: string | null;
  released_by_username: string | null;
  release_reason: string | null;
}

export interface PatternUserSummary {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  country_code: string | null;
  avatar_url: string | null;
  gender: string | null;
  created_at: string | null;
  status: string | null;
  admin_role: string | null;
  kyc_status: string | null;
  age_status: string | null;
}

export interface PatternCase {
  id: string;
  caller_id: string;
  callee_id: string;
  call_count: number;
  caller_age_minutes: number | null;
  first_call_at: string | null;
  last_call_at: string | null;
  reason: string;
  status: string;
  created_at: string;
  updated_at: string;
  released_at: string | null;
  release_reason: string | null;
  released_by_username: string | null;
  callee_banned: boolean;
  caller: PatternUserSummary | null;
  callee: PatternUserSummary | null;
  accounts: PatternAccount[];
}

export interface PatternResponse {
  total: number;
  active_cases: number;
  active_accounts: number;
  released_accounts: number;
  callee_banned_accounts: number;
  callee_banned_cases: number;
  limit: number;
  offset: number;
  rows: PatternCase[];
}

export interface PatternCallItem {
  id: string;
  created_at: string;
  status: string;
  end_reason: string | null;
  duration_seconds: number | null;
  price_per_minute: number | null;
  charged_coins: number | null;
}

export interface PatternChainEntry {
  case_id: string;
  is_this_case: boolean;
  caller_id: string;
  caller_username: string | null;
  caller_first_name: string | null;
  caller_last_name: string | null;
  caller_avatar_url: string | null;
  caller_email: string | null;
  caller_country_code: string | null;
  caller_created_at: string | null;
  caller_status: string | null;
  caller_age_minutes: number | null;
  call_count: number;
  first_call_at: string | null;
  last_call_at: string | null;
  status: string;
  created_at: string;
  caller_banned: boolean;
  caller_released_at: string | null;
  callee_banned: boolean;
  calls: PatternCallItem[] | null;
}

export interface PatternDetail {
  case: PatternCase;
  chain: PatternChainEntry[];
  timeline: PatternCallItem[] | null;
  caller: BanDossier | null;
  callee: BanDossier | null;
}

/* -------------------------------------------------------------- cihaz vakası */

export interface DeviceBanAccount {
  id: string;
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  country_code: string | null;
  avatar_url: string | null;
  created_at: string | null;
  status: string | null;
  status_before: string | null;
  role: string | null;
  admin_role: string | null;
  email_confirmed_at: string | null;
  kyc_status: string | null;
  age_status: string | null;
  last_seen_at: string | null;
  online: boolean;
  banned_at: string;
  released_at: string | null;
  released_by: string | null;
  released_by_username: string | null;
  release_reason: string | null;
}

export interface DeviceBanCase {
  id: string;
  device_hash: string;
  account_count: number;
  reason: string;
  status: string;
  created_at: string;
  updated_at: string;
  released_at: string | null;
  release_reason: string | null;
  released_by_username: string | null;
  accounts: DeviceBanAccount[];
}

export interface DeviceBanResponse {
  total: number;
  active_cases: number;
  active_accounts: number;
  released_accounts: number;
  limit: number;
  offset: number;
  rows: DeviceBanCase[];
}

export interface DeviceBanDetail {
  case: Omit<DeviceBanCase, 'accounts'>;
  account: DeviceBanAccount;
  dossier: BanDossier | null;
}

/* --------------------------------------------------------------- gerekçe gönder */

export interface SendReasonResult {
  ok: boolean;
  user_id: string;
  pushed: boolean;
  push_devices: number;
  title: string | null;
  body: string | null;
}

/* ------------------------------------------------------------------- çağrılar */

export function fetchCallPatternDetail(caseId: string): Promise<PatternDetail> {
  return rpc<PatternDetail>('admin_call_pattern_auto_ban_detail', { p_case_id: caseId });
}

export function fetchDeviceBanDetail(caseId: string, accountId: string): Promise<DeviceBanDetail> {
  return rpc<DeviceBanDetail>('admin_device_auto_ban_detail', {
    p_case_id: caseId,
    p_account_id: accountId,
  });
}

export function sendAutoBanReason(
  source: BanSource,
  accountId: string,
  message: string,
): Promise<SendReasonResult> {
  return rpc<SendReasonResult>('admin_send_auto_ban_reason', {
    p_source: source,
    p_account_id: accountId,
    p_message: message,
  });
}

/* -------------------------------------------------------------- taslak metinler */

/** Kullanıcıya gönderilecek gerekçe taslağı (3–500 karakter; düzenlenebilir). */
export function buildBanReasonDraft(input: {
  source: BanSource;
  role?: string | null;
  callCount?: number | null;
  otherUsername?: string | null;
  chainCount?: number | null;
}): string {
  if (input.source === 'device') {
    return (
      'Hesabınız aynı cihaz üzerinden açılan 3 farklı hesapla ilişkilendirildiği için ' +
      'otomatik güvenlik kuralıyla askıya alındı. Hesabın başka bir kişiye ait olmadığını ' +
      'düşünüyorsanız Destek bölümünden bize ulaşın; inceleyip yeniden açalım.'
    );
  }
  const calls = input.callCount && input.callCount > 0 ? input.callCount : 3;
  const other = input.otherUsername ? `@${input.otherUsername} ` : 'aynı yayıncıyı ';
  if (input.role === 'callee') {
    const chain = input.chainCount && input.chainCount > 1 ? input.chainCount : 3;
    return (
      `Hesabınız son 48 saat içinde ${chain} farklı yeni hesabın yalnızca sizi hedefleyerek ` +
      `araması nedeniyle otomatik güvenlik kuralıyla askıya alındı. Bu kural, yeni açılmış ` +
      `hesapların aynı kişiyi kısa sürede ${calls} kez aramasını tespit eder. ` +
      'Hatanın düzeltilmesi için Destek bölümünden bize ulaşabilirsiniz.'
    );
  }
  return (
    `Hesabınız açıldıktan kısa süre sonra ${other}kısa aralıkla ${calls} kez aradığı için ` +
    'otomatik güvenlik kuralıyla askıya alındı. Yeni hesapların aynı kişiyi art arda araması ' +
    'spam ve taciz riski taşıdığından bu kural otomatik uygulanır. Bunun bir yanlışlık ' +
    'olduğunu düşünüyorsanız Destek bölümünden bize ulaşabilirsiniz.'
  );
}
