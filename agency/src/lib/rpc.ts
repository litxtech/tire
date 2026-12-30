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

/** Ajans RPC'lerinin Türkçe hata karşılıkları (mobil `RPC_ERROR_KEYS` ile aynı anahtarlar). */
const MESSAGES: Record<string, string> = {
  not_authenticated: 'Oturumunuz sona erdi. Lütfen yeniden giriş yapın.',
  session_required: 'Oturumunuz sona erdi. Lütfen yeniden giriş yapın.',
  forbidden: 'Bu işlem için yetkiniz yok.',
  invalid_state_transition: 'Bu işlem şu anki durumda yapılamaz.',
  account_not_active: 'Hesabınız etkin değil. Destek ekibiyle iletişime geçin.',
  invalid_agency_name: 'Ajans adı geçersiz.',
  invalid_country_code: 'Ülke kodu geçersiz.',
  invalid_operating_countries: 'Faaliyet ülkeleri geçersiz.',
  invalid_application_payload: 'Başvuru bilgileri geçersiz. Alanları kontrol edin.',
  terms_required: 'Devam etmek için şartları kabul etmelisiniz.',
  application_already_submitted: 'Zaten değerlendirmede olan bir başvurunuz var.',
  application_not_found: 'Başvuru bulunamadı.',
  invitation_not_found: 'Davet bulunamadı.',
  creator_membership_not_found: 'Üretici kaydı bulunamadı.',
  user_not_found: 'Kullanıcı bulunamadı.',
  cannot_invite_self: 'Kendinizi davet edemezsiniz.',
  member_exists: 'Bu kullanıcı zaten ekipte.',
  invalid_role: 'Geçersiz rol seçildi.',
  invalid_action: 'Bu işlem desteklenmiyor.',
  agency_not_active: 'Ajans hesabı aktif değil.',
  applications_closed: 'Şu anda yeni başvuru alınmıyor.',
  payout_profile_not_found: 'Ödeme profili bulunamadı.',
  payout_profile_exists: 'Bu ödeme referansı zaten kayıtlı.',
  below_minimum_payout: 'Tutar minimum ödeme sınırının altında.',
  insufficient_available_balance: 'Kullanılabilir bakiye yetersiz.',
  exchange_rate_required: 'Döviz kuru gerekli.',
  invalid_amount: 'Tutar geçersiz.',
  invalid_client_reference: 'İşlem referansı geçersiz. Tekrar deneyin.',
  provider_reference_required: 'IBAN / hesap numarası / referans zorunludur.',
  invalid_payout_method: 'Geçersiz ödeme yöntemi.',
  invalid_account_holder: 'Hesap sahibi adı 2-120 karakter olmalıdır.',
  invalid_currency_code: 'Para birimi kodu geçersiz (örn. USD).',
  invalid_campaign_name: 'Kampanya adı geçersiz.',
  campaign_code_exists: 'Bu kampanya kodu zaten kullanılıyor.',
  campaign_not_found: 'Kampanya bulunamadı.',
  representative_not_found: 'Temsilci bulunamadı.',
  invalid_valid_days: 'Geçerlilik günü 0-365 arasında olmalıdır.',
  invalid_referral_code: 'Kod 6-16 karakter olmalı; büyük harf ve rakam kullanın.',
  referral_code_exists: 'Bu kod zaten kullanılıyor.',
  referral_code_limit: 'Kod limitine ulaşıldı.',
  invalid_commission_plan: 'Seçilen komisyon planı geçersiz.',
  creator_has_exclusive_agency: 'Üretici başka bir ajansla münhasır çalışıyor.',
  creator_membership_exists: 'Bu üretici zaten ajansınızda.',
  invalid_reason: 'Gerekçe geçersiz.',
  reason_required: 'Bu işlem için gerekçe zorunludur.',
  plan_requires_approval: 'Plan henüz onaylanmamış.',
  self_referral_not_allowed: 'Kendi kodunuzu kullanamazsınız.',
  referral_country_mismatch: 'Bu kod farklı bir ülke için tanımlanmış; kullanıcının ülkesiyle eşleşmiyor.',
  payout_currency_mismatch: 'Ödeme profili para birimi cüzdanla uyuşmuyor.',
  application_closed: 'Başvuru kapatıldığı için bu işlem yapılamaz.',
  owner_only: 'Bu işlem yalnızca ajans sahibi tarafından yapılabilir.',
  payout_profile_in_use: 'Bu profil aktif bir ödeme talebinde kullanıldığı için kaldırılamaz.',
  invalid_range: 'Tarih aralığı geçersiz.',
  range_too_large: 'Tarih aralığı çok geniş (en fazla 366 gün).',
  agency_not_found: 'Ajans bulunamadı.',
  creator_not_found: 'Üretici bulunamadı.',
  team_member_not_found: 'Ekip üyesi bulunamadı.',
  invalid_username: 'Kullanıcı adı geçersiz.',
  plan_not_found: 'Komisyon planı bulunamadı.',
  invalid_payout_profile: 'Ödeme profili bilgileri geçersiz.',
  // Kripto ödeme adresi (20270228860000_crypto_payout_rail.sql)
  crypto_payouts_disabled: 'Kripto ödemeleri şu anda kapalı; banka havalesi kullanmaya devam edebilirsiniz.',
  crypto_country_not_supported: 'Seçilen ülke için kripto ödeme adresi kullanılamaz; banka havalesi kullanılabilir.',
  invalid_crypto_asset: 'Kripto varlık geçersiz. Yalnızca USDT veya USDC seçilebilir.',
  invalid_crypto_network: 'Transfer ağı geçersiz. Lütfen TRON, Ethereum veya Polygon seçin.',
  invalid_crypto_address: 'Ödeme adresi biçimi seçilen ağla uyuşmuyor. Adresi kaynağından tekrar kopyalayın.',
  crypto_address_confirm_required: 'Adresi onaylamak için adresin son 6 karakterini yeniden yazın.',
  // İletişim / destek talepleri (20270228850000_agency_portal.sql)
  invalid_category: 'Geçersiz konu kategorisi.',
  invalid_subject: 'Konu 3-120 karakter arasında olmalıdır.',
  invalid_message: 'Mesaj 10-2000 karakter arasında olmalıdır.',
  contact_rate_limited:
    '24 saat içinde çok fazla talep gönderdiniz. Lütfen daha sonra tekrar deneyin.',
  contact_request_not_found: 'Destek talebi bulunamadı.',
  // Ajansa katılma başvuruları (20270228950000_agency_profile_page_and_join_requests.sql)
  join_request_not_found: 'Başvuru bulunamadı.',
  join_request_decided: 'Bu başvuru için zaten karar verildi.',
  join_request_pending: 'Bu ajansa bekleyen bir başvurunuz var.',
  join_request_message_too_long: 'Başvuru mesajı en fazla 500 karakter olabilir.',
  join_request_note_too_long: 'Karar notu en fazla 300 karakter olabilir.',
  join_request_rate_limited: 'Çok fazla başvuru gönderildi. Lütfen daha sonra tekrar deneyin.',
  cannot_apply_to_own_agency: 'Kendi ajansınıza başvuramazsınız.',
  agency_member_cannot_apply: 'Ajans ekibinde olduğunuz için başvuru yapılamaz.',
  agency_identity_cannot_apply: 'Ajans kimliğiyle başvuru yapılamaz.',
  user_in_agency_cannot_apply: 'Başka bir ajansa bağlı olduğunuz için yeni başvuru yapılamaz.',
  agency_applications_closed: 'Bu ajans şu anda yeni başvuru almıyor.',
  // Kimlik doğrulama (Supabase Auth)
  invalid_credentials: 'E-posta veya şifre hatalı.',
  email_not_confirmed: 'E-posta adresiniz doğrulanmamış. Doğrulama kodunu girin.',
  email_exists: 'Bu e-posta adresi zaten kayıtlı. Giriş yapmayı deneyin.',
  user_already_exists: 'Bu e-posta adresi zaten kayıtlı. Giriş yapmayı deneyin.',
  weak_password: 'Şifre en az 8 karakter olmalıdır.',
  contact_email_in_use: 'Bu e-posta adresi başka bir Sigo hesabına ait. Ajans paneli için farklı bir e-posta kullanın.',
  contact_email_required: 'Ajans paneli girişi için iletişim e-postası zorunludur.',
  invalid_contact_email: 'Geçerli bir iletişim e-postası girin.',
  contact_email_locked: 'Giriş bilgileri gönderildikten sonra iletişim e-postası değiştirilemez.',
  invalid_portal_user: 'Ajans paneli hesabı doğrulanamadı. Lütfen tekrar deneyin.',
  credentials_failed: 'Ajans paneli giriş bilgileri oluşturulamadı. Lütfen tekrar deneyin.',
  session_refresh_failed: 'Şifreniz güncellendi ancak oturum yenilenemedi. Lütfen sayfayı yenileyip yeni şifrenizle giriş yapın.',
  over_request_rate_limit:
    'Çok fazla deneme yapıldı. Lütfen bir süre bekleyip tekrar deneyin.',
  over_email_send_rate_limit:
    'Çok fazla e-posta gönderildi. Lütfen kısa bir süre sonra tekrar deneyin.',
  otp_expired: 'Doğrulama kodu geçersiz veya süresi dolmuş. Yeni kod isteyin.',
  token_expired: 'Kodun süresi dolmuş. Yeni kod isteyin.',
  invalid_otp: 'Kod hatalı. 6 haneli kodu kontrol edin.',
  username_taken: 'Bu kullanıcı adı alınmış.',
  invalid_username_signup: 'Kullanıcı adı 3-20 karakter; küçük harf, rakam ve alt çizgi olmalı.',
  underage: 'Bu hizmet için 18 yaşından büyük olmalısınız.',
  invalid_birth_date: 'Geçerli bir doğum tarihi girin (GG.AA.YYYY).',
  invalid_country: 'Ülke seçimi geçersiz.',
  signup_disabled: 'Yeni kayıt şu anda kapalı.',
  email_address_invalid: 'Geçerli bir e-posta adresi girin.',
  email_address_not_authorized: 'Bu e-posta adresine gönderim yapılamıyor.',
  same_password: 'Yeni şifre mevcut şifrenizden farklı olmalıdır.',
};

export function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const trimmed = raw.trim();
  if (MESSAGES[trimmed]) return MESSAGES[trimmed];
  const lower = trimmed.toLowerCase();
  if (lower.includes('invalid login credentials')) return MESSAGES.invalid_credentials;
  if (lower.includes('email not confirmed')) return MESSAGES.email_not_confirmed;
  if (lower.includes('user already registered')) return MESSAGES.user_already_exists;
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return MESSAGES.weak_password;
  }
  if (lower.includes('invalid_otp') || lower.includes('invalid otp')) return MESSAGES.invalid_otp;
  if (lower.includes('token has expired') || lower.includes('otp has expired')) {
    return MESSAGES.otp_expired;
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return MESSAGES.over_request_rate_limit;
  }
  if (lower.includes('jwt expired')) {
    return MESSAGES.not_authenticated;
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('network request failed')) {
    return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.';
  }
  if (lower.includes('could not find the function')) {
    return 'Bu özellik henüz sunucuda hazır değil (migration uygulanmamış olabilir).';
  }
  if (lower.includes('permission denied')) return 'Bu işlem için yetkiniz yok.';
  if (lower.includes('duplicate key')) return 'Bu kayıt zaten mevcut.';
  return trimmed || 'Beklenmeyen bir hata oluştu.';
}

/** Supabase Auth hatalarını (code alanı dolu olanlar) Türkçeye çevirir. */
export function friendlyAuthError(error: { message?: string; code?: string } | null | undefined): string {
  if (!error) return 'Beklenmeyen bir hata oluştu.';
  const code = (error.code || '').toLowerCase();
  if (code && MESSAGES[code]) return MESSAGES[code];
  return friendlyError(error.message ?? '');
}

export function errorCode(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  return raw.trim();
}
