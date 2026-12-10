import { supabase } from './supabase';

export class RpcError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RpcError';
  }
}

export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    throw new RpcError(error.message);
  }
  return data as T;
}

const MESSAGES: Record<string, string> = {
  forbidden: 'Bu işlem için yetkiniz yok.',
  not_authenticated: 'Oturumunuz sona erdi. Yeniden giriş yapın.',
  reason_required: 'Bu işlem için gerekçe zorunludur (en az 3 karakter).',
  invalid_reason: 'Geçersiz gerekçe.',
  user_not_found: 'Kullanıcı bulunamadı.',
  cannot_modify_self: 'Kendi hesabınızda bu işlemi yapamazsınız.',
  cannot_deactivate_self: 'Kendi yönetici hesabınızı devre dışı bırakamazsınız.',
  user_has_pending_withdrawals:
    'Bekleyen para çekme talebi olduğu için hesap kapatılamaz. Önce talepleri sonuçlandırın.',
  last_super_admin: 'Son aktif Süper Admin kaldırılamaz veya yetkisi düşürülemez.',
  invalid_user_update: 'Geçersiz kullanıcı güncellemesi.',
  package_code_exists: 'Bu paket kodu zaten kullanılıyor.',
  package_not_found: 'Paket bulunamadı.',
  invalid_package_code: 'Paket kodu 3-24 karakter, küçük harf/rakam/alt çizgi olmalıdır.',
  invalid_package_name: 'Paket adı geçersiz.',
  invalid_package_price: 'Paket fiyatı sıfırdan büyük olmalıdır.',
  invalid_package_coins: 'Coin miktarı sıfırdan büyük olmalıdır.',
  invalid_package_bonus: 'Bonus coin negatif olamaz.',
  invalid_price_limits: 'Fiyat aralığı 20-70 coin/dk olmalı ve alt sınır üst sınırı aşmamalıdır.',
  invalid_commission_rate: 'Komisyon oranı %0 ile %100 arasında olmalıdır.',
  invalid_effective_date: 'Yürürlük tarihi geçmişte olamaz.',
  invalid_default_language: 'Geçersiz varsayılan dil.',
  invalid_support_email: 'Geçersiz destek e-posta adresi.',
  invalid_payout_provider: 'Ödeme sağlayıcı adı 40 karakteri aşamaz.',
  invalid_hold_hours: 'Bekleme süresi 0-720 saat arasında olmalıdır.',
  invalid_min_withdrawal: 'Minimum çekim tutarı en az 20 USD olmalıdır.',
  invalid_max_withdrawal: 'Maksimum tutar minimumdan küçük olamaz.',
  invalid_usd_per_coin: 'Coin başına USD değeri sıfırdan büyük olmalıdır.',
  invalid_adjustment: 'Düzeltme tutarı veya gerekçesi geçersiz.',
  insufficient_coin_balance: "Coin bakiyesi bu düzeltme için yetersiz.",
  invalid_kyc_status: 'Geçersiz KYC durumu.',
  kyc_reason_required: 'Doğrulama dışındaki KYC kararları için gerekçe zorunludur.',
  withdrawal_not_found: 'Çekim talebi bulunamadı.',
  invalid_state_transition: 'Bu durum geçişine izin verilmiyor.',
  payout_provider_not_configured:
    'Ödeme sağlayıcısı tanımlı değil. İşlem başlatılamaz veya tamamlanamaz.',
  provider_reference_required:
    'Tamamlanma için sağlayıcı doğrulama referansı zorunludur. Butona basmak tek başına ödeme sonucu değildir.',
  withdrawal_reason_required: 'Red veya başarısızlık için gerekçe zorunludur.',
  report_not_found: 'Şikayet bulunamadı.',
  resolution_required: 'Sonuçlandırma veya reddetme için sonuç notu zorunludur.',
  invalid_report_status: 'Geçersiz şikayet durumu.',
  ticket_not_found: 'Destek talebi bulunamadı.',
  ticket_closed: 'Kapalı talebe yanıt yazılamaz.',
  invalid_ticket: 'Destek talebi geçersiz.',
  invalid_ticket_subject: 'Konu 3-120 karakter olmalıdır.',
  invalid_ticket_body: 'Mesaj 1-4000 karakter olmalıdır.',
  invalid_ticket_status: 'Geçersiz talep durumu.',
  invalid_assignee: 'Atanacak yönetici aktif değil.',
  invalid_admin_member: 'Geçersiz yönetici kaydı.',
  invalid_display_name: 'Görünen ad 80 karakteri aşamaz.',
  unknown_permission: 'Bilinmeyen izin gönderildi.',
  admin_member_not_found: 'Yönetici kaydı bulunamadı.',
  invalid_country_code: 'Ülke kodu geçersiz.',
  invalid_country_name: 'Ülke adı geçersiz.',
  invalid_dial_code: 'Telefon kodu + ile başlamalı ve yalnızca rakam içermelidir.',
  invalid_currency_code: 'Para birimi kodu geçersiz.',
  invalid_language: 'Dil kodu geçersiz.',
  invalid_language_name: 'Dil adı geçersiz.',
  invalid_sort_order: 'Sıra 1-1000 arasında olmalıdır.',
  english_required: 'İngilizce varsayılan dil kapatılamaz.',
  language_is_default: 'Varsayılan dil pasife alınamaz. Önce başka bir varsayılan seçin.',
  language_not_found: 'Dil bulunamadı.',
  language_inactive: 'Pasif dil varsayılan yapılamaz.',
  country_not_found: 'Ülke bulunamadı.',
  document_not_uploaded: 'Belge depoda bulunamadı.',
  invalid_document_path: 'Belge yolu geçersiz.',
  invalid_document_kind: 'Belge türü geçersiz.',
  invalid_mime_type: 'Desteklenmeyen dosya türü.',
  invalid_file_size: 'Dosya boyutu geçersiz (en fazla 10 MB).',
  invalid_date_range: 'Başlangıç tarihi bitişten sonra olamaz.',
  invalid_call_state: 'Çağrı durumu bu işleme uygun değil.',
};

export function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (MESSAGES[raw]) return MESSAGES[raw];
  if (raw.includes('JWT expired')) return 'Oturumunuz sona erdi. Yeniden giriş yapın.';
  if (raw.includes('duplicate key')) return 'Bu kayıt zaten mevcut.';
  if (raw.includes('permission denied')) return 'Bu işlem için yetkiniz yok.';
  if (raw.includes('Failed to fetch') || raw.includes('NetworkError')) {
    return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.';
  }
  return raw;
}
