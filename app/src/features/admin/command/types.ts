/**
 * Komuta Merkezi yük tipleri.
 *
 * Alan adları sunucu tarafındaki `admin_command_rails`, `admin_person_view`,
 * `admin_user_suggest` ve `admin_country_users` fonksiyonlarının döndürdüğü
 * jsonb anahtarlarıyla birebir aynıdır; isimlendirme
 * `supabase/migrations/20270230980000_admin_command_center.sql` içinde yaşar.
 */

/** Raylarda görünen tek satır (kişi, ülke veya vaka). */
export interface RailItem {
  user_id?: string | null;
  country_code?: string | null;
  case_id?: string | null;
  report_id?: string | null;
  ticket_id?: string | null;
  archive_id?: string | null;
  name?: string | null;
  username?: string | null;
  avatar?: string | null;
  /** Kartın üst satırı: ne olduğu (ör. "3.050 coin harcadı"). */
  label?: string | null;
  /** Kartın alt satırı: bağlam (ör. "81 işlem ·Suudi Arabistan"). */
  sub?: string | null;
  flag?: string | null;
  /** Destek/şikâyet raylarında mesaj metni. */
  body?: string | null;
  ts?: string | null;
  metric?: number | null;
  metric_kind?: string | null;
  usd?: number | null;
  status?: string | null;
  deleted?: boolean | null;
  risk?: number | null;
  disposable?: boolean | null;
  position?: number | null;
  email?: string | null;
  registered_at?: string | null;
  origin?: string | null;
  media_count?: number | null;
  reasons?: string[] | null;
  case_title?: string | null;
  account_status?: string | null;
  reporter?: string | null;
  reporter_id?: string | null;
  avatars?: Array<{ avatar?: string | null; user_id?: string | null; username?: string | null }>;
}

/**
 * Ray tanımı. Sunucu `key` alanını gönderir (id değil); ayrı bir sayı gelmez,
 * gösterilen kart adedi kullanılır. `kind` kart türünü, `tone` renk tonunu verir.
 */
export interface Rail {
  key: string;
  title: string;
  kind?: string | null;
  tone?: string | null;
  hint?: string | null;
  items: RailItem[];
}

export interface CommandSummary {
  active_now: number;
  open_cases: number;
  total_users: number;
  open_reports: number;
  open_tickets: number;
  deleted_total: number;
  signups_today: number;
  earn_today_coins: number;
  problem_accounts: number;
  spend_today_coins: number;
}

export interface CommandRails {
  rails: Rail[];
  summary: CommandSummary;
  generated_at: string | null;
  usd_per_coin: number;
  active_minutes: number;
}

/** Açılır arama kutusunun tek satırı (`admin_user_suggest`). */
export interface SuggestRow {
  user_id: string;
  username: string | null;
  name: string | null;
  avatar: string | null;
  email: string | null;
  /** Uygulamada görünen 10 haneli hesap numarası; arşiv kayıtlarında boş. */
  public_id?: string | null;
  country: string | null;
  country_code: string | null;
  deleted: boolean;
  origin: string | null;
  risk: number | null;
  coins: number | null;
  status_label: string | null;
  account_status: string | null;
  registered_at: string | null;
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

/** Sorunlu hesap kuyruğu satırı (`admin_list_problem_accounts`). */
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

/** Kayıt riski kümesi (`admin_list_signup_risk_cases`). */
export interface SignupRiskCaseRow {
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

export interface IdentityRow {
  label: string;
  value: string | null;
}

export interface PartnerRow {
  user_id: string;
  name: string | null;
  username: string | null;
  avatar: string | null;
  calls: number;
  minutes: number;
  messages: number;
  gifts_sent: number;
  gifts_received: number;
  spent_coins: number;
  spent_usd: number;
  they_earned_usd: number;
  last_call_at: string | null;
  last_message_at: string | null;
  friends: boolean;
  deleted: boolean;
}

export interface CallRow {
  ts: string | null;
  with: string | null;
  with_id: string | null;
  direction: string | null;
  status: string | null;
  seconds: number | null;
  charged_coins: number | null;
  charged_usd: number | null;
}

export interface LedgerMove {
  ts: string | null;
  type: string | null;
  delta: number;
  usd: number | null;
}

export interface SpendRow {
  type: string | null;
  coins: number;
  usd: number | null;
  deals: number;
}

export interface PurchaseRow {
  ts: string | null;
  coins: number;
  usd: number | null;
  status: string | null;
  amount_usd: number | null;
  package?: string | null;
}

export interface MoneyBlock {
  wallet: { total: number; bonus: number; purchased: number; lifetime_spent: number } | null;
  earnings: {
    available_usd: number;
    pending_usd: number;
    in_transaction_usd: number;
    withdrawn_usd: number;
    lifetime_coins: number;
  } | null;
  purchases: PurchaseRow[];
  spend_by_kind: SpendRow[];
  moves: LedgerMove[];
}

/** Canlı hesabın paylaştığı görseller (gönderi, hikâye, profil kartı). */
export interface MediaRow {
  url: string | null;
  thumb?: string | null;
  kind?: string | null;
  ts?: string | null;
  caption?: string | null;
}

/** Silinmiş hesaptan kalan görsel yedeği; base64 veri adresi ile gelir. */
export interface ArchivedMediaRow {
  data_url: string | null;
  bytes?: number | null;
  origin?: string | null;
  ts?: string | null;
}

export interface ContentCounts {
  posts?: number;
  stories?: number;
  photos_sold?: number;
  removed_posts?: number;
  private_photos?: number;
}

export interface TicketRow {
  ticket_id: string;
  subject?: string | null;
  category?: string | null;
  status?: string | null;
  status_label?: string | null;
  first_message?: string | null;
  last_message?: string | null;
  last_role?: string | null;
  created_at?: string | null;
  attachments?: unknown[] | null;
}

export interface ReportRow {
  report_id: string;
  reason?: string | null;
  status?: string | null;
  details?: string | null;
  created_at?: string | null;
  /** Hakkında rapor verilen kişi (reports_made). */
  target?: string | null;
  target_id?: string | null;
  /** Raporu atan kişi (reports_about). */
  reporter?: string | null;
  reporter_id?: string | null;
}

/** Eski cihaz imzası tablosundan gelen satır; ham hash gösterilmez. */
export interface DeviceRow {
  label?: string | null;
  accounts?: number | null;
  device_hash?: string | null;
  first_seen_at?: string | null;
  last_seen_at?: string | null;
  other_usernames?: Array<{ name?: string | null; username?: string | null; user_id?: string | null }>;
}

/** Kalıcı (yeniden kurulumda değişmeyen) cihaz imzası satırı. */
export interface StableDeviceRow {
  label?: string | null;
  accounts?: number | null;
  device_model?: string | null;
  is_emulator?: boolean | null;
  signup_ip?: string | null;
  signup_city?: string | null;
  first_seen_at?: string | null;
  last_seen_at?: string | null;
  account_names?: Array<{ name?: string | null; user_id?: string | null }>;
}

export interface ScreenshotRow {
  ts?: string | null;
  where?: string | null;
  target?: string | null;
  target_id?: string | null;
  live_call?: boolean | null;
}

export interface AdminActionRow {
  ts?: string | null;
  what?: string | null;
  admin?: string | null;
  reason?: string | null;
}

export interface AgencyRow {
  agency_id?: string | null;
  name?: string | null;
  role?: string | null;
  status?: string | null;
  since?: string | null;
}

export interface RiskCaseRow {
  case_id: string;
  title: string | null;
  advice: string | null;
  status: string | null;
  score: number | null;
  accounts: number | null;
  last_seen_at: string | null;
}

export interface RiskBlock {
  score: number | null;
  reasons: string[] | null;
  cases: RiskCaseRow[];
  is_emulator: boolean | null;
  email_domain: string | null;
  session_count: number | null;
  stable_device_accounts: number | null;
}

export interface PersonView {
  user_id: string;
  name: string | null;
  username: string | null;
  avatar: string | null;
  deleted: boolean;
  origin: string | null;
  status_label: string | null;
  vip: boolean;
  identity: IdentityRow[];
  money: MoneyBlock | null;
  partners: PartnerRow[];
  calls: CallRow[];
  content: {
    counts: ContentCounts | null;
    media: MediaRow[];
    archived: ArchivedMediaRow[];
    captions: Array<{ ts?: string | null; text?: string | null }>;
  } | null;
  tickets: TicketRow[];
  reports_about: ReportRow[];
  reports_made: ReportRow[];
  devices: DeviceRow[];
  stable_devices: StableDeviceRow[];
  screenshots: ScreenshotRow[];
  risk: RiskBlock | null;
  agency: AgencyRow[];
  actions: AdminActionRow[];
}

/** Aynı cihazı paylaşan tek hesap ve aktivite özeti (`admin_list_device_siblings`). */
export interface DeviceSiblingAccount {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  email_domain: string | null;
  device_country: string | null;
  country_name: string | null;
  profile_country: string | null;
  city: string | null;
  device_model: string | null;
  is_emulator: boolean | null;
  signup_ip: string | null;
  registered_at: string | null;
  device_first_seen_at: string | null;
  device_last_seen_at: string | null;
  account_status: string | null;
  account_status_label: string | null;
  banned_until: string | null;
  suspended_until: string | null;
  is_self: boolean;
  is_official: boolean;
  official_kind: string | null;
  is_admin: boolean;
  admin_active?: boolean;
  out_calls: number | null;
  out_seconds: number | null;
  out_coins: number | null;
  in_calls: number | null;
  in_seconds: number | null;
  in_coins: number | null;
  messages: number | null;
  coins_balance: number | null;
  coins_purchased: number | null;
  coins_spent: number | null;
  task_coins: number | null;
  earnings_usd_minor: number | null;
  screenshots: number | null;
  posts: number | null;
  risk_score: number | null;
  risk_status: string | null;
}

/** Bir cihaz imzası grubu (kalıcı imza ya da kurulum cihazı). */
export interface DeviceSiblingGroup {
  kind: 'stable' | 'install';
  kind_label: string | null;
  hash: string;
  hash_short: string | null;
  device_model: string | null;
  os_name: string | null;
  os_version: string | null;
  platform: string | null;
  is_emulator: boolean | null;
  first_seen_at: string | null;
  last_seen_at: string | null;
  account_count: number | null;
  distinct_countries: number | null;
  accounts: DeviceSiblingAccount[];
}

export interface DeviceSiblings {
  user_id: string;
  account: { username: string | null; display_name: string | null } | null;
  groups: DeviceSiblingGroup[];
  summary: { stable_groups: number; install_groups: number; total_accounts: number } | null;
}
