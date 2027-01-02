import { rpc } from './rpc';

/**
 * Komuta Merkezi sözleşmesi.
 *
 * Sunucu tarafı: supabase/migrations/20270230980000_admin_command_center.sql
 * Etiketlerin tamamı sunucuda Türkçe üretilir; istemci ham kod, slug veya hash
 * göstermez. Okuma ve yazmalar `security definer` RPC'leriyle yapılır.
 */

export interface RailItem {
  user_id: string | null;
  country_code: string | null;
  case_id: string | null;
  report_id: string | null;
  ticket_id: string | null;
  archive_id: string | null;
  name: string | null;
  username: string | null;
  avatar: string | null;
  label: string | null;
  sub: string | null;
  flag: string | null;
  body: string | null;
  ts: string | null;
  metric: number | null;
  metric_kind: string | null;
  usd: number | null;
  status: string | null;
  deleted: boolean | null;
  risk: number | null;
  disposable: number | null;
  position: number | null;
  email: string | null;
  registered_at: string | null;
  origin: string | null;
  media_count: number | null;
  reasons: string[] | null;
  case_title: string | null;
  account_status: string | null;
  reporter: string | null;
  reporter_id: string | null;
  avatars: Array<{ avatar: string | null; user_id: string | null; username: string | null }> | null;
}

/** Sunucu `key` alanını gönderir (id değil); ayrı sayaç yoktur. */
export interface Rail {
  key: string;
  title: string;
  kind?: string | null;
  tone?: string | null;
  hint?: string | null;
  items: RailItem[];
}

export interface CommandSummary {
  active_now: number | null;
  signups_today: number | null;
  total_users: number | null;
  problem_accounts: number | null;
  open_cases: number | null;
  open_tickets: number | null;
  open_reports: number | null;
  spend_today_coins: number | null;
  earn_today_coins: number | null;
  deleted_total: number | null;
}

export interface CommandRails {
  rails: Rail[];
  summary: CommandSummary | null;
  generated_at: string | null;
  usd_per_coin: number | null;
  active_minutes: number | null;
}

export interface SuggestRow {
  user_id: string;
  name: string | null;
  username: string | null;
  avatar: string | null;
  country: string | null;
  country_code: string | null;
  status_label: string | null;
  account_status: string | null;
  registered_at: string | null;
  email: string | null;
  coins: number | null;
  risk: number | null;
  deleted: boolean | null;
  origin: string | null;
}

export interface CountryUsers {
  total: number;
  country: {
    code: string;
    name: string | null;
    users: number;
    today: number;
    active: number;
    disposable: number;
  } | null;
  rows: Array<{
    user_id: string;
    username: string | null;
    name: string | null;
    avatar: string | null;
    label: string | null;
    sub: string | null;
    ts: string | null;
    coins: number | null;
    earned_coins: number | null;
    risk: number | null;
    status_label: string | null;
    account_status: string | null;
    registered_at: string | null;
  }>;
}

export interface ProblemAccountRow {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  email: string | null;
  email_domain: string | null;
  country: string | null;
  country_name: string | null;
  city: string | null;
  device_model: string | null;
  stable_hash?: string | null;
  device_account_count?: number | null;
  is_official?: boolean;
  is_admin?: boolean;
  signup_ip: string | null;
  score: number | null;
  reasons: string[] | null;
  reasons_tr: string[] | null;
  status: string | null;
  account_status: string | null;
  account_status_label: string | null;
  banned_until: string | null;
  registered_at: string | null;
  last_seen_at: string | null;
  coins: number | null;
  cases: Array<{
    case_id: string;
    kind: string | null;
    status: string | null;
    score: number | null;
    title: string | null;
    advice: string | null;
  }>;
}

export interface ProblemAccountsPage {
  total: number;
  rows: ProblemAccountRow[];
  summary: { open_cases: number; flagged_accounts: number; high_risk: number } | null;
}

export interface RiskCaseRow {
  id: string;
  kind: string | null;
  title: string | null;
  advice: string | null;
  status: string | null;
  score: number | null;
  reasons: string[] | null;
  reasons_tr: string[] | null;
  email_domains: string[] | null;
  device_model: string | null;
  os_version: string | null;
  country: string | null;
  country_name: string | null;
  city: string | null;
  window_start: string | null;
  window_end: string | null;
  created_at: string | null;
  account_count: number | null;
  flagged_count: number | null;
  accounts: Array<{
    user_id: string;
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
    email: string | null;
    score: number | null;
    status: string | null;
    reasons_tr: string[] | null;
    account_status: string | null;
    account_status_label: string | null;
    created_at: string | null;
  }>;
}

export function loadCommandRails(activeMinutes = 30): Promise<CommandRails> {
  return rpc<CommandRails>('admin_command_rails', { p_active_minutes: activeMinutes });
}

export function suggestUsers(query: string, limit = 10): Promise<{ rows: SuggestRow[]; total: number }> {
  return rpc<{ rows: SuggestRow[]; total: number }>('admin_user_suggest', { p_query: query, p_limit: limit });
}

export function loadCountryUsers(code: string, limit = 60, offset = 0): Promise<CountryUsers> {
  return rpc<CountryUsers>('admin_country_users', { p_code: code, p_limit: limit, p_offset: offset });
}

export function loadProblemAccounts(input: {
  scope?: string;
  search?: string;
  minScore?: number;
  limit?: number;
  offset?: number;
} = {}): Promise<ProblemAccountsPage> {
  return rpc<ProblemAccountsPage>('admin_list_problem_accounts', {
    p_scope: input.scope ?? 'open',
    p_search: input.search?.trim() ? input.search.trim() : null,
    p_min_score: input.minScore ?? 0,
    p_limit: input.limit ?? 60,
    p_offset: input.offset ?? 0,
  });
}

export function loadRiskCases(
  input: { status?: string; search?: string; limit?: number; offset?: number } = {}
): Promise<{ total: number; rows: RiskCaseRow[] }> {
  return rpc<{ total: number; rows: RiskCaseRow[] }>('admin_list_signup_risk_cases', {
    p_status: input.status ?? 'open',
    p_search: input.search?.trim() ? input.search.trim() : null,
    p_limit: input.limit ?? 30,
    p_offset: input.offset ?? 0,
  });
}

/**
 * Sorunlu hesap kararı: yalnızca izleme/temizleme. Erişim engeli ayrı işlemde
 * ve ayrı yetkide (users.manage) tutulur; tek tıklamayla kimse banlanmaz.
 */
export function reviewProblemAccount(userId: string, action: 'clear' | 'watch', note?: string) {
  return rpc<unknown>('admin_review_signup_account', {
    p_user_id: userId,
    p_action: action,
    p_note: note ?? null,
  });
}

export function dismissRiskCase(caseId: string, reason: string) {
  return rpc<unknown>('admin_dismiss_signup_risk_case', { p_case_id: caseId, p_reason: reason });
}

export interface SupportAttachment {
  kind: 'image' | 'video';
  url: string;
  file_name: string | null;
  width: number | null;
  height: number | null;
}

/** Destek konuşmasına yönetici cevabı + en fazla 4 ek. */
export function sendSupportMessage(input: {
  ticketId: string;
  body: string;
  status?: 'in_progress' | 'waiting_user' | 'resolved' | 'closed';
  assignToMe?: boolean;
  attachments?: SupportAttachment[];
  reason?: string;
}): Promise<unknown> {
  return rpc<unknown>('admin_support_send_message', {
    p_ticket_id: input.ticketId,
    p_body: input.body,
    p_new_status: input.status ?? 'in_progress',
    p_assign_to_me: input.assignToMe ?? true,
    p_attachments: input.attachments ?? [],
    p_reason: input.reason ?? null,
  });
}

/**
 * Ray başlığındaki "Tümü" bağlantısı. Yeni bir liste sayfası uydurmak yerine
 * panelde zaten çalışan uzman sayfaya gider; yetki yoksa bağlantı hiç çizilmez,
 * yönetici boş veya reddedilmiş bir sayfaya düşmez.
 */
export function railListTarget(key: string, has: (permission: string) => boolean): string | null {
  switch (key) {
    case 'problem':
    case 'suspects':
      return '/problem-accounts';
    case 'support':
      // Destek kutusu yönetim panelinden kaldırıldı (uygulama içi Mesajlar > Destek).
      return null;
    case 'complaints':
      return has('reports.view') ? '/reports' : null;
    case 'deleted':
      return has('users.view') ? '/self-deleted-users' : null;
    case 'countries':
    case 'new_signups':
      return has('users.view') ? '/users' : null;
    case 'active_now':
      return has('dashboard.view') ? '/today' : has('users.view') ? '/users' : null;
    case 'spenders':
      return has('finance.center.view') ? '/finance-center?section=spending' : null;
    case 'instant_earners':
    case 'top_earners':
      return has('finance.view') ? '/earnings' : null;
    default:
      return null;
  }
}

/** Ham cihaz hash'i ekrana yazılmaz; kısa ve okunur etiket üretilir. */export function deviceLabel(hash: string | null | undefined): string {
  const raw = (hash ?? '').trim();
  return raw ? `Cihaz ${raw.slice(0, 6).toUpperCase()}` : 'Bilinmeyen cihaz';
}
