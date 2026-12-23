import { supabase } from '@/services/supabase';

export class AdminApiError extends Error {
  constructor(
    public readonly code: string | null,
    message: string
  ) {
    super(message);
    this.name = 'AdminApiError';
  }
}

const ERROR_MESSAGES: Record<string, string> = {
  forbidden: 'Bu işlem için yetkiniz yok.',
  mfa_required: 'Kapı kodu doğrulaması gerekli. Yönetim paneline yeniden giriş yapın.',
  not_authenticated: 'Oturum bulunamadı. Yeniden giriş yapın.',
  reason_required: 'İşlem nedeni en az 3 karakter olmalı.',
  wealth_week_required: 'Hafta seçilmedi.',
  wealth_coins_invalid: 'Haftalık coin 0 ile 1.000.000.000.000 arasında tam sayı olmalıdır.',
  wealth_entry_not_found: 'Kullanıcı seçilen haftanın sıralamasında bulunamadı.',
  user_not_found: 'Kullanıcı bulunamadı.',
  post_not_found: 'Gönderi bulunamadı.',
  report_not_found: 'Şikâyet bulunamadı.',
  withdrawal_not_found: 'Çekim talebi bulunamadı.',
  friendship_not_found: 'Arkadaşlık kaydı bulunamadı.',
  friendship_not_active: 'Bu kayıt zaten sonlanmış.',
  device_not_found: 'Cihaz kaydı bulunamadı.',
  task_not_found: 'Görev bulunamadı.',
  submission_not_found: 'Görev gönderimi bulunamadı.',
  task_earn_already_rewarded: 'Bu görev zaten ödenmiş; tekrar işlem yapılamaz.',
  task_earn_reason_required: 'Bu işlem için bir neden yazın.',
  task_earn_review_hold: 'Bu gönderim henüz incelemeye uygun değil.',
  invalid_status: 'Geçersiz durum değeri.',
  invalid_action: 'Geçersiz işlem.',
  invalid_feature_key: 'Özellik anahtarı geçersiz.',
  invalid_feature_state: 'Geçersiz özellik durumu.',
  invalid_platform: 'Geçersiz platform.',
  invalid_limits: 'Ayarlar izin verilen aralığın dışında.',
  invalid_cursor: 'Sayfalama bilgisi geçersiz. Listeyi yenileyin.',
  invalid_slug: 'Geçersiz anahtar.',
  invalid_sort: 'Geçersiz sıralama değeri.',
  post_deleted: 'Gönderi silinmiş; işlem yapılamaz.',
  last_super_admin: 'Son aktif süper yönetici kaldırılamaz.',
  insufficient_permission: 'Bu işlem için yetkiniz yok.',
  withdrawal_blocked: 'Bekleyen çekim talepleri nedeniyle işlem engellendi.',
  payout_not_configured: 'Ödeme sağlayıcısı tanımlı değil.',
  commission_not_configured: 'Komisyon oranı tanımlı değil.',
  usd_per_coin_not_configured: 'USD/coin değeri tanımlı değil.',
  platform_closed: 'Hesap kapatıldı; işlem yapılamaz.',
  cannot_modify_self: 'Bu işlemi kendi hesabınızda yapamazsınız.',
  cannot_delete_self: 'Kendi hesabınızı silemezsiniz.',
  super_admin_required: 'Bu işlem yalnızca süper yönetici tarafından yapılabilir.',
  delete_reason_too_short: 'Silme gerekçesi en az 10 karakter olmalı.',
  user_is_admin: 'Yönetici hesapları silinemez; önce yönetici yetkisini kaldırın.',
  user_is_official: 'Resmî Sigo hesabı silinemez.',
  agency_owner: 'Ajans sahibi hesabı silinemez; önce ajansı devredin veya kapatın.',
  pending_withdrawals: 'Bekleyen para çekme talepleri varken hesap silinemez.',
  deletion_in_progress: 'Bu hesap için silme işlemi zaten devam ediyor.',
  delete_conflict: 'Hesap başka kayıtlarla ilişkili olduğu için silinemedi.',
  invalid_user: 'Geçersiz kullanıcı seçimi.',
  invalid_recipients: 'Geçerli alıcı seçilmedi.',
  no_recipients: 'Seçilen kullanıcıların geçerli bir e-posta adresi yok.',
  invalid_subject: 'Konu 1-200 karakter arasında olmalıdır.',
  invalid_email_body: 'Mesaj 1-20.000 karakter arasında olmalıdır.',
  invalid_schedule_time: 'Zamanlanmış gönderim en az 1 dakika ve en fazla 1 yıl sonrası için olmalıdır.',
  email_not_found: 'E-posta kaydı bulunamadı.',
  withdrawal_pending: 'Çözüm bekleyen para çekme talebi nedeniyle hesap silinemedi.',
  invalid_user_status: 'Bu kullanıcının durumu bu işleme uygun değil.',
  invalid_ban_duration: 'Ban süresi 1 saat ile 10 yıl arasında olmalı.',
  invalid_user_id: 'Geçersiz kullanıcı kimliği.',
  invalid_message_limit: 'Günlük mesaj kotası 0 ile 10000 arasında bir tam sayı olmalıdır.',
  invalid_post_limit: 'Günlük gönderi kotası 0 ile 1000 arasında bir tam sayı olmalıdır.',
  invalid_metric: 'Geçersiz sıralama ölçütü.',
  invalid_telegram_url:
    'Telegram bağlantısı https://t.me/+davet veya https://t.me/kullanici biçiminde olmalıdır.',
  invalid_support_url: 'Destek bağlantısı https:// ile başlayan geçerli bir adres olmalıdır.',
  invalid_support_channel: 'Geçersiz destek kanalı.',
  invalid_email: 'Geçerli bir e-posta adresi girin.',
  email_exists: 'Bu e-posta adresi başka bir hesapta kullanılıyor.',
  user_has_no_email: 'Kullanıcının kayıtlı e-posta adresi yok.',
  rate_limited: 'Çok fazla istek gönderildi; birkaç dakika sonra tekrar deneyin.',
  admin_service_not_configured: 'Sunucuda yönetim işlevi yapılandırılmamış.',
  call_not_found: 'Görüşme kaydı bulunamadı.',
  call_not_active: 'Görüşme artık aktif değil.',
  call_not_live: 'Görüşme odası şu anda canlı değil.',
  invalid_room: 'Görüşme odası geçersiz.',
  audit_log_failed: 'Denetim kaydı yazılamadığı için izleme başlatılmadı.',
  invalid_response: 'Sunucudan geçersiz yanıt geldi.',
  live_error: 'İzleme başlatılamadı. Tekrar deneyin.',
  auth_service_unavailable: 'Kimlik servisine ulaşılamadı. Tekrar deneyin.',
  email_address_invalid: 'Geçerli bir e-posta adresi girin.',
  user_already_exists: 'Bu e-posta adresi başka bir hesapta kullanılıyor.',
  invalid_default_language: 'Desteklenmeyen bir varsayılan dil seçildi.',
  invalid_support_email: 'Geçerli bir destek e-posta adresi girin.',
  invalid_price_limits: 'Arama fiyatı 20–70 coin arasında ve alt sınır üst sınırdan küçük olmalı.',
  invalid_commission_rate: 'Komisyon oranı %0 ile %100 arasında olmalı.',
  invalid_effective_date: 'Yürürlük tarihi şu andan önce olamaz.',
  invalid_usd_per_coin: 'Coin değeri sıfırdan büyük olmalı.',
  invalid_hold_hours: 'Bekleme süresi 0–720 saat arasında olmalı.',
  invalid_payout_provider: 'Ödeme sağlayıcı adı en fazla 40 karakter olabilir.',
  invalid_withdrawal_limits: 'Çekim limitleri geçersiz.',
  application_not_found: 'Ajans başvurusu bulunamadı.',
  application_already_submitted: 'Bu başvuru zaten gönderilmiş.',
  agency_not_found: 'Ajans bulunamadı.',
  agency_not_active: 'Ajans aktif değil; işlem yapılamaz.',
  payout_not_found: 'Ödeme talebi bulunamadı.',
  profile_not_found: 'Ödeme profili bulunamadı.',
  plan_not_found: 'Komisyon planı bulunamadı.',
  attribution_not_found: 'Atıf kaydı bulunamadı.',
  invalid_state_transition: 'Bu durumdan istenen işleme geçilemez.',
  reason_required_for_reverse: 'Ters kayıt için gerekçe zorunludur.',
  provider_reference_required: 'Ödendi işaretlemek için sağlayıcı referansı zorunludur.',
  invalid_country_code: 'Ülke kodu geçersiz.',
  invalid_agency_name: 'Ajans adı geçersiz.',
  invalid_plan_payload: 'Komisyon planı bilgileri geçersiz.',
  invalid_plan_type: 'Komisyon planı türü geçersiz.',
  invalid_calculation_method: 'Hesaplama yöntemi geçersiz.',
  invalid_revenue_basis: 'Gelir esası geçersiz.',
  invalid_commission_rate_bps: 'Komisyon oranı geçersiz.',
  invalid_plan_transition: 'Plan bu durumdan istenen duruma geçirilemez.',
  invalid_exchange_rate: 'Döviz kuru geçersiz.',
  invalid_agency_patch: 'Ajans güncellemesi geçersiz.',
  invalid_settings_patch: 'Ajans ayarları geçersiz.',
  invalid_patch: 'Gönderilen değişiklik geçersiz.',
  invalid_min_coins: 'Coin eşiği 1 ile 1.000.000 arasında tam sayı olmalı.',
  settings_not_found: 'Ayar kaydı bulunamadı.',
  invalid_report_kind: 'Geçersiz rapor türü.',
  invalid_report_format: 'Geçersiz rapor biçimi.',
  empty_report_content: 'Rapor içeriği boş olamaz.',
  report_too_large: 'Rapor dosyası izin verilen boyutu aşıyor.',
  fee_already_recorded: 'Bu ödeme için ücret zaten kaydedilmiş.',
  invalid_report: 'Rapor seçimi geçersiz.',
  invalid_call: 'Görüşme seçimi geçersiz.',
  invalid_agency: 'Ajans seçimi geçersiz.',
  alert_settings_missing: 'Anomali uyarı ayarları tanımlı değil.',
  closure_date_in_future: 'Kapanış tarihi gelecekte olamaz.',
  closure_date_required: 'Kapanış tarihi zorunludur.',
  closure_date_too_old: 'Kapanış tarihi çok eski.',
  fee_schedule_not_found: 'Ücret planı bulunamadı.',
  invalid_fee_bps: 'Komisyon oranı geçersiz.',
  invalid_fee_minor: 'Ücret tutarı geçersiz.',
  invalid_fixed_fee_minor: 'Sabit ücret tutarı geçersiz.',
  invalid_granularity: 'Geçersiz zaman aralığı.',
  invalid_payment: 'Ödeme seçimi geçersiz.',
  invalid_schedule: 'Ücret planı geçersiz.',
  invalid_settings: 'Ayarlar geçersiz.',
  payment_not_found: 'Ödeme bulunamadı.',
  payment_not_paid: 'Ödeme ödenmiş durumda değil.',
  provider_required: 'Sağlayıcı zorunludur.',
  range_too_large_for_daily: 'Bu aralık günlük toplama için çok geniş.',
  range_too_large_for_hourly: 'Bu aralık saatlik toplama için çok geniş.',
  range_too_large_for_weekly: 'Bu aralık haftalık toplama için çok geniş.',
  too_many_buckets: 'Çok fazla zaman dilimi istendi; aralığı daraltın.',
  immutable_financial_record: 'Finansal kayıtlar değiştirilemez veya silinemez.',
  document_not_found: 'Belge kaydı bulunamadı.',
  document_not_attached: 'Belge henüz bir ajansa bağlı değil; başvuru belgeleri onay sonrası ajansa devrolur.',
  rejection_reason_required: 'Ret kararı için gerekçe zorunludur.',
};

function rawMessage(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  const candidate = error as { message?: string; details?: string; hint?: string };
  return candidate.message ?? candidate.details ?? candidate.hint ?? '';
}

export function adminErrorMessage(error: unknown): string {
  if (error instanceof AdminApiError) return error.message;
  const message = rawMessage(error).trim();
  const lower = message.toLowerCase();

  if (/network request failed|failed to fetch|networkerror|timeout/.test(lower)) {
    return 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.';
  }
  if (/row-level security|permission denied/.test(lower)) {
    return 'Bu kayda erişim yetkiniz yok.';
  }
  const known = Object.keys(ERROR_MESSAGES).find((key) => lower.includes(key));
  if (known) return ERROR_MESSAGES[known];
  return message || 'İşlem tamamlanamadı. Tekrar deneyin.';
}

export async function adminRpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new AdminApiError(error.code ?? null, adminErrorMessage(error));
  return data as T;
}

export function newIdempotencyKey(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `mobile-${Date.now().toString(36)}-${random}`;
}

const ADMIN_API_URL = (process.env.EXPO_PUBLIC_MEDIA_API_URL ?? '').replace(/\/+$/, '');

export type AdminAuthAction = 'email' | 'recovery';

/**
 * E-posta değiştirme ve şifre sıfırlama e-postası işlemleri Supabase Auth
 * admin API'si gerektirir; bu yüzden medya Worker'ı üzerinden çalışır.
 * Yetki Worker'da admin_me + users.manage ile yeniden doğrulanır.
 * Hesap silme ise admin_hard_delete_user RPC'si üzerinden (süper yönetici
 * korumalı, kurtarma arşivli) yürütülür.
 */
export async function adminAuthAction(
  action: AdminAuthAction,
  userId: string,
  reason: string,
  email?: string
): Promise<{ ok: boolean; audit_logged: boolean }> {
  if (!ADMIN_API_URL) {
    throw new AdminApiError('admin_service_not_configured', 'Sunucuda yönetim işlevi yapılandırılmamış.');
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new AdminApiError('not_authenticated', 'Oturum bulunamadı. Yeniden giriş yapın.');
  }

  let res: Response;
  try {
    res = await fetch(`${ADMIN_API_URL}/admin/user-actions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ action, user_id: userId, reason, email }),
    });
  } catch {
    throw new AdminApiError(null, 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.');
  }

  const payload = (await res.json().catch(() => null)) as
    | { ok?: boolean; audit_logged?: boolean; error?: string }
    | null;
  if (!res.ok) {
    const code = payload?.error ?? null;
    if (code === 'not found') {
      throw new AdminApiError(code, 'Yönetim işlevi sunucuda henüz yayınlanmadı; güncelleme gerekli.');
    }
    throw new AdminApiError(code, adminErrorMessage(code ? new Error(code) : null));
  }
  return { ok: payload?.ok === true, audit_logged: payload?.audit_logged === true };
}

export interface Paged<T> {
  total: number;
  limit: number;
  offset: number;
  rows: T[];
}

export interface AdminMe {
  user_id: string;
  role: 'super_admin' | 'admin' | 'finance' | 'moderator' | 'support';
  active: boolean;
  mfa_required: boolean;
  display_name: string | null;
  username: string;
  avatar_url: string | null;
  email: string | null;
  status: string;
  permissions: string[];
}

export interface DashboardData {
  generated_at: string;
  range: { from: string; to: string };
  users: { total: number; new_in_range: number; active_24h: number; online_now: number };
  calls: { completed_in_range: number; total_minutes_in_range: number; started_in_range: number };
  coins: {
    paid_sales_minor: number;
    purchased_coins_sold_in_range: number;
    bonus_coins_distributed_in_range: number;
    spent_in_range: number;
    refunded_in_range: number;
  };
  commission: { accrued_minor_in_range: number; accrued_coins_in_range: number };
  earnings: { pending_minor_current: number; available_minor_current: number };
  queues: {
    pending_withdrawals: number;
    pending_withdrawal_minor: number;
    failed_payments_in_range: number;
    pending_kyc: number;
    open_reports: number;
  };
  series: Array<{
    date: string;
    signups?: number;
    calls?: number;
    sales_minor?: number;
    spent_coins?: number;
    commission_minor?: number;
  }>;
}

export interface UserRow {
  id: string;
  username: string;
  email: string | null;
  country_code: string | null;
  avatar_url: string | null;
  created_at: string;
  status: string;
  language: string;
  email_confirmed_at: string | null;
  age_status: string | null;
  kyc_status: string | null;
  online: boolean;
  last_seen_at: string | null;
  admin_role: string | null;
}

export interface UserDetailData {
  user_id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  country_code: string | null;
  created_at: string;
  updated_at: string;
  price_per_minute: number;
  discoverable: boolean;
  email: string | null;
  email_confirmed_at: string | null;
  birth_date: string;
  language: string;
  status: string;
  legacy_role: string;
  show_last_seen: boolean;
  age_verification: { status: string; provider: string | null; reviewed_at: string | null } | null;
  kyc: {
    status: string;
    provider: string | null;
    provider_reference: string | null;
    decision_reason: string | null;
    submitted_at: string | null;
    reviewed_at: string | null;
  } | null;
  admin_member: {
    role: string;
    active: boolean;
    mfa_required: boolean;
    display_name: string | null;
    created_at: string;
  } | null;
  last_seen_at: string | null;
  online: boolean;
  coin_wallet: { purchased_coins: number; bonus_coins: number; spent_coins: number; total_coins: number };
  earnings_wallet: {
    pending_minor: number;
    available_minor: number;
    in_transaction_minor: number;
    withdrawn_minor: number;
  };
  payout_methods: Array<{
    id: string;
    method: string;
    account_holder: string | null;
    bank_name: string | null;
    bank_country: string | null;
    iban: string | null;
    account_number: string | null;
    bank_address: string | null;
    iban_last4: string | null;
    account_last4: string | null;
    is_default: boolean;
    active: boolean;
    created_at: string | null;
  }>;
  counts: {
    calls_total: number;
    reports_against: number;
    open_reports_against: number;
    blocks_made: number;
    withdrawals_total: number;
    pending_withdrawals: number;
    support_tickets_open: number;
  };
}

export interface FinanceOverview {
  settings: {
    commission_rate_bps: number | null;
    configured: boolean;
    usd_per_coin_micros: number | null;
    bonus_spend_first: boolean;
    min_withdrawal_minor: number;
    max_withdrawal_minor: number | null;
    payout_provider: string | null;
  };
  payments: {
    paid_count: number;
    gross_sales_minor: number;
    purchased_coins_sold: number;
    bonus_coins_distributed: number;
    pending_count: number;
    failed_count: number;
    refunded_count: number;
  };
  refunds: { refund_count: number; refunded_minor: number };
  coins: {
    spent_coins: number;
    refunded_coins: number;
    admin_adjustments: number;
    purchased_balance_total: number;
    bonus_balance_total: number;
  };
  calls: { billed_seconds: number; charged_coins: number; shortfall_coins: number; charged_calls: number };
  earnings: {
    net_minor: number;
    net_coins: number;
    pending_configuration_entries: number;
    pending_minor_current: number;
    available_minor_current: number;
    in_transaction_minor_current: number;
    withdrawn_minor_current: number;
  };
  withdrawals: Record<string, { count: number; amount_minor: number }>;
  exchange_rates: Array<{ base: string; quote: string; rate_micros: number; source: string; fetched_at: string }>;
}

export interface PaymentRow {
  id: string;
  user_id: string;
  username: string;
  email: string | null;
  package_code: string | null;
  amount_minor: number;
  currency: string;
  base_coins: number;
  bonus_coins: number;
  total_coins: number;
  provider: string;
  status: string;
  provider_payment_id: string | null;
  failure_code: string | null;
  created_at: string;
  paid_at: string | null;
  refunded_at: string | null;
}

export interface WithdrawalRow {
  id: string;
  user_id: string;
  username: string;
  amount_minor: number;
  currency: string;
  status: string;
  requested_at: string;
  resolved_at: string | null;
  payout_snapshot?: unknown;
}

export interface CoinPackage {
  id: string;
  code: string;
  name: string;
  price_minor: number;
  currency: string;
  base_coins: number;
  bonus_coins: number;
  total_coins: number;
  active: boolean;
  sort_order: number;
  highlighted: boolean;
  store_product_id: string | null;
  created_at: string;
  updated_at: string;
  paid_purchase_count: number;
}

export interface LedgerRow {
  id: string;
  user_id: string;
  username: string | null;
  entry_type: string;
  coin_kind: string;
  delta: number;
  balance_before: number;
  balance_after: number;
  status: string;
  payment_id: string | null;
  call_charge_id: string | null;
  created_at: string;
}

export interface CallRow {
  id: string;
  room_name: string;
  status: string;
  price_per_minute: number;
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  end_reason: string | null;
  billing_status: string;
  billed_seconds: number | null;
  charged_coins: number | null;
  caller_id: string;
  caller_username: string;
  caller_country: string | null;
  callee_id: string;
  callee_username: string;
  callee_country: string | null;
  computed_coins: number | null;
  shortfall_coins: number | null;
  bonus_coins_spent: number | null;
  purchased_coins_spent: number | null;
  earnings_net_minor: number | null;
  earnings_net_coins: number | null;
  commission_minor: number | null;
  commission_coins: number | null;
}

export interface FeedOverview {
  settings: {
    enabled: boolean;
    max_photos: number;
    max_image_bytes: number;
    max_video_bytes: number;
    max_video_seconds: number;
    max_caption_length: number;
    max_comment_length: number;
    preview_seconds: number;
    updated_at: string | null;
    updated_by: string | null;
  };
  counts: {
    visible: number;
    under_review: number;
    removed: number;
    posts_7d: number;
    reports_open: number;
    reports_total: number;
    pending_friend_requests: number;
  };
}

export interface FeedPost {
  id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  caption: string | null;
  status: string;
  review_safe: boolean;
  feed_hidden: boolean;
  feed_hidden_at: string | null;
  feed_hidden_by: string | null;
  feed_hidden_reason: string | null;
  report_count: number;
  created_at: string;
  removed_at: string | null;
  removal_reason: string | null;
  like_count: number;
  comment_count: number;
  media_count: number;
  media: Array<{ kind: string; url: string; thumb_url: string | null; duration_ms: number | null }>;
}

export interface FeedReport {
  id: string;
  content_type: string;
  content_id: string;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
  reporter_id: string;
  reporter_username: string | null;
  reported_user_id: string;
  reported_username: string | null;
  content_text: string | null;
}

export interface ReportRow {
  id: string;
  status: string;
  reason: string;
  details: string | null;
  created_at: string;
  updated_at: string;
  reporter_id: string;
  reporter_username: string;
  reported_user_id: string;
  reported_username: string;
  admin_note: string | null;
  resolution: string | null;
  handled_by: string | null;
  resolved_at: string | null;
  handled_by_username: string | null;
}

export interface AdminTask {
  id: string;
  code: string;
  task_type: 'daily' | 'weekly' | 'special';
  condition_type: string;
  title: Record<string, string>;
  description: Record<string, string>;
  target_count: number;
  reward_coins: number;
  auto_claim: boolean;
  active: boolean;
  starts_at: string;
  ends_at: string | null;
  country_codes: string[] | null;
  signup_after: string | null;
  signup_before: string | null;
  segment: string;
  max_claims_total: number | null;
  daily_budget_coins: number | null;
  sort_order: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  total_completions: number;
  total_coins: number;
  completions_today: number;
  coins_today: number;
  last_completion_at: string | null;
  flagged_completions: number;
}

export interface TaskStats {
  range: { from: string; to: string };
  totals: {
    completions: number;
    coins_distributed: number;
    unique_users: number;
    avg_coins_per_user: number;
    completion_rate: number;
    active_task_users_today: number;
    active_users_in_range: number;
    suspicious_rewards: number;
    flagged_invites: number;
    task_driven_new_users: number;
    task_driven_new_users_this_week: number;
  };
  per_task: Array<{
    task_id: string;
    code: string;
    title: Record<string, string>;
    task_type: string;
    active: boolean;
    completions: number;
    coins: number;
    unique_users: number;
    flagged: number;
  }>;
}

export interface WealthEntry {
  rank: number;
  user_id: string;
  username: string;
  avatar_url: string | null;
  coins: number;
  level_code: string | null;
  level_name: Record<string, string> | null;
}

export interface WealthBoard {
  week_start: string;
  week_end: string;
  is_current: boolean;
  is_finalized: boolean;
  participant_count: number;
  total_coins: number;
  entries: WealthEntry[];
  settings_enabled: boolean;
}

export interface WealthOverview {
  settings: {
    enabled: boolean;
    last_run_at: string | null;
    last_sync_at: string | null;
    updated_at: string | null;
  };
  current: WealthBoard;
  weeks: {
    current_week: string;
    weeks: Array<{
      week_start: string;
      participant_count: number;
      total_coins: number;
      finalized: boolean;
      is_current: boolean;
    }>;
  };
  queue: { counts: Record<string, number>; oldest_due_at: string | null };
  overrides?: Array<{
    week_start: string;
    user_id: string;
    username: string | null;
    coins: number;
    reason: string;
    updated_at: string;
  }>;
  suspicious: Array<{
    id: string;
    user_id: string;
    username: string | null;
    provider: string;
    status: string;
    amount_minor: number;
    currency: string;
    total_coins: number | null;
    paid_at: string | null;
    refunded_at: string | null;
    flag: string;
  }>;
}

export interface AdminMemberRow {
  user_id: string;
  username: string;
  email: string;
  role: 'super_admin' | 'admin' | 'finance' | 'moderator' | 'support';
  active: boolean;
  mfa_required: boolean;
  display_name: string | null;
  created_at: string;
  updated_at: string;
  permissions: string[];
}

export interface AdminCandidate {
  id: string;
  username: string;
  email: string;
  country_code: string | null;
}

export interface AuditRow {
  id: number;
  actor_id: string | null;
  actor_username: string | null;
  actor_role: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  before_data: unknown;
  after_data: unknown;
  reason: string | null;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface FinanceAuditRow {
  id: string;
  actor_id: string | null;
  actor_username: string | null;
  action: string;
  target_user_id: string | null;
  target_username: string | null;
  entity: string;
  entity_id: string | null;
  details: unknown;
  created_at: string;
}

export interface PlatformSettings {
  platform: {
    default_language: string;
    min_call_price: number;
    max_call_price: number;
    support_email: string | null;
    maintenance_mode: boolean;
    updated_at: string;
  };
  finance: {
    commission_rate_bps: number | null;
    usd_per_coin_micros: number | null;
    bonus_spend_first: boolean;
    min_withdrawal_minor: number;
    max_withdrawal_minor: number | null;
    earnings_hold_hours: number | null;
    payout_provider: string | null;
    payout_batch_day: number;
    distribution_ready: boolean;
  };
}

export interface FriendshipRow {
  id: string;
  requester_id: string;
  requester_username: string;
  requester_avatar_url: string | null;
  addressee_id: string;
  addressee_username: string;
  addressee_avatar_url: string | null;
  status: string;
  created_at: string;
  responded_at: string | null;
  updated_at: string;
}

export interface PushDeviceRow {
  id: string;
  user_id: string;
  username: string;
  platform: string;
  environment: string;
  disabled: boolean;
  token_tail: string;
  created_at: string;
  last_seen_at: string;
}

export interface CallDetail extends CallRow {
  billing_started_at: string | null;
  billing_last_verified_at: string | null;
  call_charge_id: string | null;
  commission_rate_bps: number | null;
  usd_per_coin_micros: number | null;
  gross_coins: number | null;
  net_coins: number | null;
  gross_minor: number | null;
  net_minor: number | null;
  earnings_status: string | null;
}

export interface ReportDetail extends ReportRow {
  reporter_country: string | null;
  reported_country: string | null;
}

export interface KycRow {
  user_id: string;
  username: string;
  country_code: string | null;
  status: string;
  gender: string | null;
  profile_gender: string | null;
  identity_verified: boolean | null;
  provider: string | null;
  provider_reference: string | null;
  decision_reason: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  created_at: string;
  document_count: number;
}

export interface KycDocumentRow {
  id: string;
  kind: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
}

export interface KycDetail {
  review: {
    user_id: string;
    username: string;
    country_code: string | null;
    created_at: string;
    status: string | null;
    gender: string | null;
    profile_gender: string | null;
    identity_verified: boolean | null;
    provider: string | null;
    provider_reference: string | null;
    decision_reason: string | null;
    submitted_at: string | null;
    reviewed_at: string | null;
    age_status: string | null;
    email: string | null;
  };
  documents: KycDocumentRow[];
}

export interface AdminAlert {
  id: string;
  event: string;
  title: string | null;
  body: string | null;
  deepLink: string | null;
  readAt: string | null;
  createdAt: string;
  userId: string | null;
  avatarUrl: string | null;
  username: string | null;
}

export interface CommissionHistoryRow {
  id: string;
  rate_bps: number;
  effective_from: string;
  reason: string | null;
  created_by: string | null;
  created_by_username: string | null;
  created_at: string;
}

export interface CommissionRow {
  id: string;
  callee_id: string;
  callee_username: string | null;
  call_charge_id: string | null;
  gross_coins: number;
  commission_coins: number;
  commission_rate_bps: number | null;
  gross_minor: number | null;
  commission_minor: number;
  status: string;
  created_at: string;
}

export interface TaskRewardRow {
  id: string;
  user_id: string;
  username: string | null;
  task_id: string;
  task_code: string;
  title: Record<string, string>;
  coins: number;
  period_start: string | null;
  period_end: string | null;
  flagged: boolean;
  risk_flags: unknown;
  ledger_id: string | null;
  created_at: string;
}

export interface FeedPostDetail {
  id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  caption: string | null;
  status: string;
  review_safe: boolean;
  feed_hidden: boolean;
  feed_hidden_at: string | null;
  feed_hidden_by: string | null;
  feed_hidden_reason: string | null;
  report_count: number;
  created_at: string;
  removed_at: string | null;
  removal_reason: string | null;
  account_status: string;
  like_count: number;
  comment_count: number;
  media: Array<{ kind: string; url: string; thumb_url: string | null; width: number | null; height: number | null; duration_ms: number | null }>;
  reports: FeedReport[];
}

export interface CursorPage<T> {
  items: T[];
  next_cursor: { created_at: string; id: string } | null;
}

export interface AdminLevelRow {
  code: string;
  name: Record<string, string>;
  min_total_coins: number;
  sort_order: number;
  is_active: boolean;
  reached_count?: number;
  current_count?: number;
}

export interface AdminFrameRow {
  id: string;
  code: string;
  name: Record<string, string>;
  description: Record<string, string>;
  rarity: string;
  collection: string | null;
  design: string;
  image_url: string | null;
  price_coins: number | null;
  level_code: string | null;
  is_active: boolean;
  sort_order: number;
  owned_count: number;
}

export interface AdminFramesData {
  levels: AdminLevelRow[];
  frames: AdminFrameRow[];
}

export interface AdminLevelStats {
  levels: AdminLevelRow[];
  unranked_count: number;
  purchaser_count: number;
  total_users: number;
  total_purchased_coins: number;
}

export interface AdminUserLevelInfo {
  user_id: string;
  total_purchased_coins: number;
  level: { code: string; name: Record<string, string>; min_total_coins: number; sort_order: number } | null;
  next_level: { code: string; name: Record<string, string>; min_total_coins: number; sort_order: number } | null;
  coins_to_next: number | null;
  frames: {
    earned_count: number;
    level_count: number;
    purchase_count: number;
    grant_count: number;
  };
}

export interface AdminUserFrameRow {
  frame_id: string;
  code: string;
  name: Record<string, string>;
  rarity: string;
  source: string;
  price_paid_coins: number | null;
  granted_at: string;
}

export interface AdminMemberLite {
  user_id: string;
  username: string;
  email: string;
  role: string;
  active: boolean;
  mfa_required: boolean;
  display_name: string | null;
  created_at: string;
  updated_at: string;
  permissions: string[];
}

