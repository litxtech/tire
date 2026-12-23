import { adminErrorMessage, adminRpc } from '@/features/admin/api';
import { supabase } from '@/services/supabase';

export type Rec = Record<string, any>;

export interface FinanceRange {
  from_date?: string | null;
  to_date?: string | null;
  timezone?: string | null;
  from?: string | null;
  to?: string | null;
}

/**
 * Finansal Kontrol Merkezi hata kodları. Daha uzun/specific anahtarlar önce gelir;
 * ilk substring eşleşmesi kullanılır (ör. invalid_report_kind, invalid_report'dan önce).
 */
const FINANCE_ERRORS: Record<string, string> = {
  invalid_refund: 'Sağlayıcı iade kimliği geçersiz.',
  invalid_payment_state: 'Bu ödeme bu işlem için uygun durumda değil.',
  not_admin: 'Bu işlem için yetkiniz yok.',
  invalid_report_kind: 'Geçersiz rapor türü.',
  invalid_report_format: 'Geçersiz rapor biçimi.',
  empty_report_content: 'Rapor içeriği boş olamaz.',
  report_too_large: 'Rapor dosyası izin verilen boyutu aşıyor.',
  report_not_found: 'Rapor arşivde bulunamadı.',
  fee_already_recorded: 'Bu ödeme için ücret zaten kaydedilmiş.',
  fee_schedule_not_found: 'Ücret planı bulunamadı.',
  alert_settings_missing: 'Anomali uyarı ayarları tanımlı değil.',
  closure_date_in_future: 'Kapanış tarihi gelecekte olamaz.',
  closure_date_required: 'Kapanış tarihi zorunludur.',
  closure_date_too_old: 'Kapanış tarihi çok eski.',
  range_too_large_for_daily: 'Bu aralık günlük toplama için çok geniş.',
  range_too_large_for_hourly: 'Bu aralık saatlik toplama için çok geniş.',
  range_too_large_for_weekly: 'Bu aralık haftalık toplama için çok geniş.',
  immutable_financial_record: 'Finansal kayıtlar değiştirilemez veya silinemez.',
  invalid_report: 'Rapor seçimi geçersiz.',
  invalid_granularity: 'Geçersiz zaman aralığı.',
  invalid_fixed_fee_minor: 'Sabit ücret tutarı geçersiz.',
  invalid_fee_bps: 'Komisyon oranı geçersiz.',
  invalid_fee_minor: 'Ücret tutarı geçersiz.',
  invalid_settings: 'Ayarlar geçersiz.',
  invalid_schedule: 'Ücret planı geçersiz.',
  invalid_platform: 'Geçersiz platform.',
  invalid_payment: 'Ödeme seçimi geçersiz.',
  invalid_action: 'Geçersiz işlem.',
  invalid_call: 'Görüşme seçimi geçersiz.',
  invalid_agency: 'Ajans seçimi geçersiz.',
  invalid_user: 'Geçersiz kullanıcı.',
  payment_not_paid: 'Ödeme ödenmiş durumda değil.',
  payment_not_found: 'Ödeme bulunamadı.',
  provider_required: 'Sağlayıcı zorunludur.',
  too_many_buckets: 'Çok fazla zaman dilimi istendi; aralığı daraltın.',
  agency_not_found: 'Ajans bulunamadı.',
  call_not_found: 'Görüşme bulunamadı.',
  user_not_found: 'Kullanıcı bulunamadı.',
  invalid_currency: 'Geçersiz para birimi.',
  forbidden: 'Bu işlem için yetkiniz yok.',
};

export async function fcRpc<T = Rec>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    const raw = (error.message ?? '').toLowerCase();
    const key = Object.keys(FINANCE_ERRORS).find((k) => raw.includes(k));
    throw new Error(key ? FINANCE_ERRORS[key] : adminErrorMessage(error));
  }
  return data as T;
}

/** Finansal denetim kaydı (view_report, share_report, export_csv vb.) — sunucu yetkiyi doğrular. */
export function logFinanceAction(
  action: string,
  entity?: string | null,
  entityId?: string | null,
  details?: Record<string, unknown>
): void {
  void adminRpc('finance_log_action', {
    p_action: action,
    p_entity: entity ?? null,
    p_entity_id: entityId ?? null,
    p_details: details ?? {},
  }).catch(() => {
    // Denetim kaydı başarısız olsa bile kullanıcı akışını kesme; sunucu tarafı denetim yine de tutulur.
  });
}

export function numStr(value: unknown, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : fallback;
}

export function asArray<T = Rec>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function asRec(value: unknown): Rec {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Rec) : {};
}
