import { mediaApiFetch } from '@/services/apiClient';
import { ApiError } from '@/services/errors';
import { supabase } from '@/services/supabase';
import type { AppLaunchKey, AppLaunchMode } from '@/features/appLaunch/catalog';
import type { AvatarCharacterConfig } from '@/features/avatarBuilder/types';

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
  // Tam ekran açılır duyurular (popup announcements).
  invalid_announcement_eyebrow: 'Duyuru üst etiketi 1-80 karakter olmalı.',
  invalid_cards: 'Duyuru en az 1 en fazla 12 kart içermelidir.',
  invalid_card_accent: 'Kart vurgu rengi geçersiz.',
  invalid_card_title: 'Kart başlığı 1-120 karakter olmalı.',
  invalid_card_body: 'Kart metni en fazla 2000 karakter olabilir.',
  invalid_card_media:
    'Kart medyası geçersiz; resim/video https bağlantısı olmalı veya YouTube linki tanınmalı.',
  invalid_card_link:
    'Bağlantı düğmesi için etiket (1-60) ve geçerli adres (https:// ya da / ile başlayan uygulama yolu) girilmeli.',
  invalid_priority: 'Öncelik -1000 ile 1000 arasında tam sayı olmalı.',
  announcement_not_found: 'Duyuru bulunamadı; silinmiş olabilir.',
  // Uygulama güncelleme kapısı (bkz. features/appUpdate/config.ts).
  invalid_min_version: 'Sürüm 1.3 ya da 1.3.0 biçiminde olmalı (rakam, en fazla üç bölüm).',
  invalid_update_platform: 'Geçersiz işletim sistemi seçimi.',
  update_note_too_long: 'Karşılama notu en fazla 280 karakter olabilir.',
  wealth_week_required: 'Hafta seçilmedi.',
  wealth_coins_invalid: 'Haftalık coin 0 ile 1.000.000.000.000 arasında tam sayı olmalıdır.',
  wealth_entry_not_found: 'Kullanıcı seçilen haftanın sıralamasında bulunamadı.',
  user_not_found: 'Kullanıcı bulunamadı.',
  invalid_level_code: 'Seviye kodu 3-32 karakter küçük harf, rakam veya alt çizgi olmalı.',
  invalid_level_name: 'Seviye adı Türkçe ve İngilizce dolu olmalı.',
  invalid_level_threshold:
    'Görüşme dakikası ve aktif gün eşikleri 0 veya üzeri tam sayı olmalı; ikisi birden 0 olamaz.',
  level_threshold_exists: 'Bu dakika ve aktif gün birleşimi başka bir seviyede kullanılıyor.',
  too_many_ids: 'Tek seferde en fazla 200 kullanıcı sorgulanabilir.',
  post_not_found: 'Gönderi bulunamadı.',
  report_not_found: 'Şikâyet bulunamadı.',
  // Şikayet mahkemesi (rapor sonucu + taraflarla oda).
  court_not_found: 'Mahkeme odası bulunamadı; kapatılmış ya da silinmiş olabilir.',
  court_closed: 'Bu mahkeme kapatılmış; yeni işlem yapılamaz.',
  court_reporter_unavailable: 'Şikayetçi hesabına ulaşılamadığı için mahkeme açılamadı.',
  court_reported_unavailable: 'Şikayet edilen hesaba ulaşılamadığı için mahkeme açılamadı.',
  room_closed: 'Mahkeme kapatıldı; yeni mesaj yazılamaz.',
  room_banned: 'Bu hesap odadan çıkarıldığı için yazamaz.',
  room_owner_protected: 'Grup sahibi (Sigo) moderatör olarak atanamaz; zaten grubun sahibidir.',
  message_too_long: 'Tanıtım mesajı en fazla 4000 karakter olabilir.',
  not_a_member: 'Bu odanın üyesi değilsiniz.',
  photo_not_found: 'Özel fotoğraf ilanı bulunamadı; listeyi yenileyin.',
  private_photo_not_found: 'Özel fotoğraf ilanı bulunamadı; listeyi yenileyin.',
  photo_already_removed: 'Bu özel fotoğraf ilanı zaten kaldırılmış.',
  withdrawal_not_found: 'Çekim talebi bulunamadı.',
  invalid_payout_details: 'Ödeme bilgileri 2-500 karakter arasında olmalı.',
  invalid_payout_note: 'Ödeme notu en fazla 300 karakter olabilir.',
  insufficient_earnings: 'Çekilebilir kazanç bakiyesi bu tutar için yetersiz.',
  withdrawal_already_open: 'Bu kullanıcının zaten açık bir çekim talebi var; önce onu sonuçlandırın.',
  payout_method_not_found: 'Kullanıcının aktif ödeme yöntemi bulunamadı.',
  // Yönetici ödeme bilgisi ekleme/düzenleme (admin_upsert_payout_method).
  invalid_payout_method: 'Ödeme yöntemi türü geçersiz.',
  invalid_account_holder: 'Hesap sahibi adı 2-120 karakter arasında olmalı.',
  invalid_bank_name: 'Banka / kurum adı 1-120 karakter arasında olmalı.',
  invalid_bank_country: 'Banka ülkesi 2 harfli ülke kodu olmalı (örn. TR, US).',
  invalid_bank_address: 'Banka adresi bu ödeme yönteminde kullanılamaz.',
  invalid_iban: 'IBAN geçersiz. Ülke kodunu ve rakamları kontrol edin.',
  invalid_account_number: 'Hesap numarası 4-34 karakter arasında olmalı.',
  invalid_crypto_asset: 'Kripto varlığı desteklenmiyor (USDT veya USDC).',
  invalid_crypto_network: 'Kripto ağı desteklenmiyor.',
  invalid_crypto_address: 'Kripto adresi seçilen varlık ve ağ için geçersiz.',
  crypto_payouts_disabled: 'Kripto ödemeleri şu anda kapalı.',
  crypto_country_not_supported: 'Bu ülke için kripto ödemesi yapılamaz.',
  payout_method_in_use: 'Açık bir çekim talebi bu ödeme bilgisini kullanıyor; hedef bilgiler değiştirilemez.',
  kyc_required: 'Kullanıcı kimlik doğrulamasını (KYC) tamamlamadan çekim talebi açılamaz.',
  below_minimum_withdrawal: 'Tutar, kullanıcı için izin verilen minimum çekim tutarının altında.',
  above_maximum_withdrawal: 'Tutar, izin verilen maksimum çekim tutarının üzerinde.',
  invalid_amount: 'Ödeme tutarı sıfırdan büyük olmalıdır.',
  invalid_provider_reference: 'İşlem referansı 3-200 karakter arasında olmalı.',
  invalid_document_title: 'Belge başlığı 2-120 karakter arasında olmalı.',
  invalid_document_note: 'Belge notu en fazla 500 karakter olabilir.',
  invalid_document_type: 'Belge yalnızca JPG, PNG, WebP veya PDF olabilir.',
  invalid_document_size: 'Belge boyutu en fazla 10 MB olabilir.',
  invalid_document_path: 'Belge yolu geçersiz.',
  document_file_missing: 'Belge dosyası depoda bulunamadı; yeniden yükleyin.',
  friendship_not_found: 'Arkadaşlık kaydı bulunamadı.',
  friendship_not_active: 'Bu kayıt zaten sonlanmış.',
  device_not_found: 'Cihaz kaydı bulunamadı.',
  task_not_found: 'Görev bulunamadı.',
  invalid_reward_changes: 'Coin değeri 1-100000 arasında tam bir sayı olmalı.',
  reward_copy_outdated: 'Bazı dillerdeki coin rakamı otomatik taşınmadı; görev metnini elle güncelle.',
  submission_not_found: 'Görev gönderimi bulunamadı.',
  task_earn_already_rewarded: 'Bu görev zaten ödenmiş; tekrar işlem yapılamaz.',
  task_earn_reason_required: 'Bu işlem için bir neden yazın.',
  task_earn_review_hold: 'Bu gönderim henüz incelemeye uygun değil.',
  invalid_status: 'Geçersiz durum değeri.',
  invalid_ticket_attachment: 'Destek eki geçersiz.',
  too_many_ticket_attachments: 'Bir destek bildirimine en fazla 4 medya eklenebilir.',
  invalid_action: 'Geçersiz işlem.',
  invalid_seat_count: 'Koltuk sayısı 1 ile 16 arasında olmalıdır.',
  invalid_feature_key: 'Özellik anahtarı geçersiz.',
  invalid_feature_state: 'Geçersiz özellik durumu.',
  invalid_most_loved_mode: 'En Sevilenler sıralama kaynağı geçersiz.',
  invalid_most_loved_gender: 'En Sevilenler cinsiyet filtresi geçersiz.',
  discover_card_columns_1_3: 'Kişi penceresi boyutu 1, 2 veya 3 sütun olabilir.',
  invalid_platform: 'Geçersiz platform.',
  invalid_limits: 'Ayarlar izin verilen aralığın dışında.',
  invalid_cursor: 'Sayfalama bilgisi geçersiz. Listeyi yenileyin.',
  invalid_slug: 'Geçersiz anahtar.',
  invalid_sort: 'Geçersiz sıralama değeri.',
  invalid_banner_code: 'Kampanya adı en az 3 karakter olmalı; küçük harf, rakam veya tire kullanın.',
  invalid_banner_template: 'Geçersiz banner görünümü seçildi.',
  invalid_banner_status: 'Geçersiz yayın durumu.',
  invalid_banner_title: 'Banner metni 2–46 karakter olmalı.',
  invalid_banner_subtitle: 'Açıklama en fazla 60 karakter olabilir.',
  invalid_banner_cta: 'Buton yazısı en fazla 18 karakter olabilir.',
  invalid_banner_badge: 'Rozet yazısı en fazla 16 karakter olabilir.',
  invalid_banner_target: 'Bannerın açacağı ekran geçersiz; listeden seçin.',
  invalid_banner_priority: 'Sıralama değeri 1 ile 1000 arasında olmalı.',
  invalid_banner_window: 'Bitiş tarihi geçmişte kalamaz; yeni bir süre seçin.',
  banner_code_exists: 'Bu kampanya adı zaten kullanılıyor.',
  banner_not_found: 'Banner bulunamadı; listeyi yenileyin.',
  post_deleted: 'Gönderi silinmiş; işlem yapılamaz.',
  last_super_admin: 'Son aktif süper yönetici kaldırılamaz.',
  insufficient_permission: 'Bu işlem için yetkiniz yok.',
  withdrawal_blocked: 'Bekleyen çekim talepleri nedeniyle işlem engellendi.',
  conversation_not_found: 'Bu sohbet resmî hesabın gelen kutusunda değil.',
  room_not_found: 'Sesli sohbet odası bulunamadı.',
  message_not_found: 'Mesaj bulunamadı; sohbeti yenileyin.',
  seller_not_found: 'Yetkili satıcı hesabı bulunamadı.',
  invalid_kind: 'Mesaj türü geçersiz.',
  invalid_message: 'Mesaj 1-4000 karakter arasında olmalıdır.',
  account_not_active: 'Hesap etkin değil; bu kullanıcıya mesaj gönderilemez.',
  blocked: 'Kullanıcı engellediği için mesaj gönderilemez.',
  message_not_delivered: 'Mesaj iletilemedi; tekrar deneyin.',
  payout_not_configured: 'Ödeme sağlayıcısı tanımlı değil.',
  commission_not_configured: 'Komisyon oranı tanımlı değil.',
  usd_per_coin_not_configured: 'USD/coin değeri tanımlı değil.',
  platform_closed: 'Hesap kapatıldı; işlem yapılamaz.',
  cannot_modify_self: 'Bu işlemi kendi hesabınızda yapamazsınız.',
  cannot_delete_self: 'Kendi hesabınızı silemezsiniz.',
  super_admin_required: 'Bu işlem yalnızca süper yönetici tarafından yapılabilir.',
  platform_health_config_missing: 'Alarm ayarları kaydı bulunamadı; migration tam uygulanmamış olabilir.',
  invalid_quota: 'Limit sıfırdan büyük bir sayı olmalıdır.',
  invalid_key: 'Tanımsız limit satırı.',
  no_recipient: 'Alarm alıcısı tanımlı değil. Önce e-posta adresi ekleyin.',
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
  invalid_notice_kind: 'Geçersiz bildirim türü seçildi.',
  invalid_notice_title: 'Başlık 1-60 karakter arasında olmalıdır.',
  invalid_notice_body: 'Açıklama en fazla 240 karakter olabilir.',
  invalid_expires_days: 'Geçerlilik süresi 1-90 gün arasında tam sayı olmalıdır.',
  notice_limit_reached:
    'Kullanıcının zaten 5 açık bildirimi var; yeni göndermek için önce birini iptal edin.',
  notice_not_found: 'Bildirim bulunamadı; listeyi yenileyin.',
  notice_not_active: 'Bu bildirim artık aktif değil; iptal edilemez.',
  invalid_message_limit: 'Günlük mesaj kotası 0 ile 10000 arasında bir tam sayı olmalıdır.',
  invalid_post_limit: 'Günlük gönderi kotası 0 ile 1000 arasında bir tam sayı olmalıdır.',
  invalid_metric: 'Geçersiz sıralama ölçütü.',
  invalid_telegram_url:
    'Telegram bağlantısı https://t.me/+davet veya https://t.me/kullanici biçiminde olmalıdır.',
  invalid_support_url: 'Destek bağlantısı https:// ile başlayan geçerli bir adres olmalıdır.',
  invalid_support_channel: 'Geçersiz destek kanalı.',
  invalid_email: 'Geçerli bir e-posta adresi girin.',
  email_exists: 'Bu e-posta adresi başka bir hesapta kullanılıyor.',
  invalid_password: 'Şifre 8-72 karakter olmalı ve en az bir harf ile bir rakam içermelidir.',
  weak_password: 'Şifre en az 8 karakter olmalı ve bir harf ile rakam içermelidir.',
  password_update_failed: 'Şifre güncellenemedi; tekrar deneyin.',
  email_update_failed: 'E-posta güncellenemedi; tekrar deneyin.',
  recovery_send_failed: 'Sıfırlama e-postası gönderilemedi; tekrar deneyin.',
  user_has_no_email: 'Kullanıcının kayıtlı e-posta adresi yok.',
  rate_limited: 'Çok fazla istek gönderildi; birkaç dakika sonra tekrar deneyin.',
  admin_service_not_configured: 'Sunucuda yönetim işlevi yapılandırılmamış.',
  call_not_found: 'Görüşme kaydı bulunamadı.',
  call_not_active: 'Görüşme artık aktif değil.',
  call_mismatch: 'Ödeme bu görüşmeye bağlanamadı: alıcı görüşmenin tarafı değil.',
  call_not_answered: 'Görüşme henüz cevaplanmadığı için paket bu görüşmeye bağlanamaz.',
  call_ended: 'Görüşme sona erdikten sonra paket bu görüşmeye bağlanamaz.',
  invalid_payment_call: 'Geçersiz ödeme/görüşme bağlantısı.',
  invalid_environment: 'Geçersiz ortam filtresi (live veya test).',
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
  application_not_found: 'Başvuru bulunamadı.',
  application_already_submitted: 'Bu başvuru zaten gönderilmiş.',
  agency_not_found: 'Ajans bulunamadı.',
  agency_not_active: 'Ajans aktif değil; işlem yapılamaz.',
  agency_approve_requires_provision:
    'Ajans başvuruları doğrudan onaylanamaz. "Onayla ve hesap aç" ile panel hesabını oluştur.',
  not_an_agency_application: 'Bu işlem yalnızca ajans programı başvuruları için geçerlidir.',
  rejected_application: 'Bu başvuru reddedilmiş; hesap açılamaz.',
  contact_email_in_use:
    'Bu e-posta başka bir hesapta kayıtlı. Güvenlik için mevcut hesabın şifresi sıfırlanmaz; ajans için ayrı hesap adresi ile tekrar deneyin.',
  username_taken: 'Hesap adı zaten kullanılıyor.',
  invalid_username: 'Hesap adı 3–20 karakter, küçük harf/rakam/alt çizgi olmalı.',
  owner_user_not_found: 'Ajans sahibi hesabı bulunamadı.',
  provision_failed: 'Ajans hesabı oluşturulamadı. Tekrar deneyin.',
  already_provisioned: 'Bu başvuru için ajans hesabı zaten açık.',
  payout_not_found: 'Ödeme talebi bulunamadı.',
  profile_not_found: 'Ödeme profili bulunamadı.',
  plan_not_found: 'Komisyon planı bulunamadı.',
  attribution_not_found: 'Atıf kaydı bulunamadı.',
  invalid_state_transition: 'Bu durumdan istenen işleme geçilemez.',
  publisher_not_approved: 'Bu işlem yalnızca onaylı yayıncı için yapılabilir.',
  payout_address_missing: 'Başvuruda geçerli bir kripto cüzdan adresi yok; onaylanamaz.',
  invalid_wallet_address: 'Kripto cüzdan adresi geçersiz.',
  no_payout_balance: 'Çekilebilir yayıncı bakiyesi yok.',
  payout_not_disputed: 'Bu makbuz itiraz durumunda değil.',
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
  // Duyuru ayarları: "invalid_settings" genel anahtarından ÖNCE gelmeli, yoksa
  // adminErrorMessage genel mesajı ilk eşleşme olarak döndürür.
  invalid_settings_payload: 'Ayar yükü geçersiz; en az bir alan göndermelisiniz.',
  invalid_settings_value: 'Ayar değeri geçersiz: sayılar tam, anahtarlar kendi türünde olmalı.',
  invalid_settings_range: 'Ayar değeri izin verilen aralığın dışında.',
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
  request_not_found: 'Bilgi talebi bulunamadı.',
  invalid_request_status: 'Bu talebin mevcut durumu bu işleme izin vermiyor.',
  invalid_request_kind: 'Geçersiz bilgi talebi türü.',
  invalid_request_fields: 'Seçilen alanlar bu talep türüyle uyumlu değil.',
  no_fields_selected: 'En az bir alan seçmelisiniz.',
  too_many_fields: 'Tek talepte en fazla 24 alan istenebilir.',
  // Canlı alan kataloğu (20270228780000_info_requests_live_catalog.sql).
  field_in_use: 'Bu alan aktif bir talepte kullanılıyor; silinemez. Önce kapat (devre dışı bırak).',
  field_not_in_catalog: 'Bu anahtar katalogda yok; anahtarı küçük harf ve boşluksuz yaz.',
  labels_required: 'Türkçe ve İngilizce etiket zorunludur.',
  label_too_long: 'Etiket en fazla 90 karakter olabilir.',
  invalid_group_key: 'Bölüm anahtarı küçük harf, rakam ve alt çizgiyle en az 2 karakter olmalı.',
  invalid_field_definition: 'Alan tanımı geçersiz (anahtar, tip, uzunluk veya kalıp hatalı).',
  request_already_pending:
    'Bu kullanıcı için aynı türde bekleyen bir talep zaten var. Açık talebi iptal edip yenisini açabilirsin.',
  invalid_decision: 'Geçersiz inceleme kararı; kabul veya ret seçin.',
  request_expired:
    'Talebin son tarihi geçti; kullanıcı artık yanıt gönderemez. Bilgi almak için yeni bir talep aç.',
  invalid_answers: 'Yanıt biçimi geçersiz.',
  no_field_values: 'En az bir dolu alan göndermelisiniz.',
  unexpected_fields: 'Gönderilen alanlar talep listesinde yok.',
  missing_fields: 'Zorunlu alanlar eksik bırakılmış.',
  invalid_source_locale: 'Kaynak dil desteklenen diller arasında değil.',
  invalid_target_locale: 'Hedef dil desteklenen diller arasında değil.',
  invalid_window: 'Bitiş zamanı başlangıçtan önce olamaz; başlangıç zorunludur.',
  invalid_cover_kind: 'Kapak türü resim veya video olmalı.',
  invalid_media_url:
    'Medya adresi https:// ile başlamalı, boşluk içermemeli ve 12–500 karakter olmalıdır.',
  invalid_media_payload: 'Medya listesi geçersiz; en fazla 10 kayıt gönderilebilir.',
  invalid_media_kind: 'Medya türü resim veya video olmalı.',
  invalid_chip_token: 'Buton işareti "a1" biçiminde olmalı (a + rakam).',
  duplicate_chip_token: 'Aynı buton işareti iki kez tanımlanamaz.',
  invalid_link_payload: 'Buton listesi geçersiz; en fazla 12 buton tanımlanabilir.',
  invalid_link_kind: 'Buton türü metin içi, blok butonu veya alt bağlantı olmalı.',
  invalid_link_target_kind: 'Hedef türü uygulama ekranı, uygulama içi web veya dış bağlantı olmalı.',
  invalid_link_labels: 'Buton etiketleri dil=eşlemesi olarak gönderilmeli.',
  link_label_too_long: 'Buton etiketi en fazla 40 karakter olabilir.',
  invalid_link_style: 'Buton görünümü hap, altı çizili veya yumuşak olmalı.',
  invalid_link_icon: 'Buton simgesi küçük harf, rakam, tire veya alt tire içerebilir.',
  // Toplu bildirim (Sigo Hesabı > Bildirimler). Kısa "invalid_link" anahtarı
  // yukarıdaki invalid_link_* anahtarlarından SONRA gelmeli; eşleşme sözlük
  // sırasına göre ilk alt dizeyi seçer.
  invalid_title: 'Başlık 1-100 karakter arasında olmalı.',
  invalid_body: 'Açıklama 1-1000 karakter arasında olmalı.',
  invalid_link: 'Bağlantı “/” ile uygulama içi yol ya da http(s):// ile tam adres olmalı.',
  invalid_image: 'Görsel adresi https:// ile başlayan geçerli bir adres olmalı.',
  no_targets: 'Bu kitlede bildirim alacak kullanıcı yok.',
  route_target_required: 'Uygulama ekranı hedefi için ekran ve anahtar seçmelisiniz.',
  web_target_required: 'Web hedefi için bağlantı adresi yazmalısınız.',
  invalid_target_route: 'Hedef ekran adresi "/" ile başlamalı ve köşeli parantez içermemelidir.',
  invalid_target_key: 'Hedef anahtarı geçersiz; özellik listesinden seçin.',
  invalid_translation_status: 'Çeviri durumu taslak, makine, tamamlandı veya eksik olmalı.',
  invalid_translation_excerpt: 'Çeviri özeti en fazla 180 karakter olabilir.',
  invalid_translation_blocks: 'Çeviri gövdesi geçersiz; buton işaretlerini koruyarak çevirin.',
  translation_title_required: 'Onaylanan çeviride başlık 2–90 karakter olmalıdır.',
  translation_blocks_required: 'Onaylanan çeviride gövde boş olamaz.',
  machine_needs_review:
    'Makine çevirisi onaylanmadan tamamlandı sayılmaz; önce metni kontrol edin.',
  edit_source_locale_in_content:
    'Kaynak dil metin düzenleyiciden değil, duyurunun temel ayarlarından değişir.',
  start_time_passed: 'Başlangıç zamanı geçmişte; planlamak için geleceğe bir saat seçin.',
  unknown_setting_key: 'Tanınmayan ayar alanı gönderildi.',
  invalid_animation_style: 'Geçersiz animasyon görünümü.',
  invalid_banner_theme: 'Şerit paleti tanınmıyor; listeden bir palet seç.',
  invalid_banner_accent: 'Vurgu rengi #rrggbb biçiminde olmalı (örn. #ff8a3d).',
  invalid_banner_icon: 'Simge adı küçük harf, rakam, - ve _ içermeli (örn. megaphone).',
  invalid_transition: 'Geçiş türü kayma veya solma olmalı.',
  settings_missing: 'Duyuru ayarları sunucuda tanımlı değil.',
  invalid_field_values: 'Bazı alan değerleri biçim veya uzunluk kurallarına uymuyor.',
  // Resmî hesap toplu mesajı (20270228680000_official_broadcast.sql)
  invalid_audience: 'Geçersiz hedef kitle seçimi.',
  invalid_attachments:
    'Eklerden biri geçersiz. En fazla 20 resim/video eklenebilir; lütfen kaldırıp yeniden yükleyin.',
  no_sendable_targets:
    'Bu filtrede gönderilebilecek aktif kullanıcı yok. Filtreyi genişlet veya hedef kitleyi değiştir.',
  broadcast_not_found: 'Bildirim kaydı bulunamadı; listeyi yenileyin.',
  // Yönetici çevirisi (worker /admin/translations)
  ai_not_configured: 'Yapay zekâ bağlantısı yapılandırılmamış. Web paneldeki Bağlantı sekmesinden ekleyin.',
  ai_unavailable: 'Çeviri servisine ulaşılamadı. Biraz sonra tekrar deneyin.',
  ai_invalid_response: 'Çeviri üretilemedi. Tekrar deneyin.',
  invalid_language: 'Çeviri dili geçersiz.',
  invalid_text: 'Çevrilecek metin boş veya çok uzun.',
  invalid_item: 'Çeviri isteğindeki kayıt geçersiz.',
  too_many_items: 'Çok fazla mesaj birden çevriliyor; listeyi kısaltıp tekrar deneyin.',
  service_key_missing: 'Sunucu yapılandırması eksik; çeviri devre dışı.',
  translation_unavailable: 'Çeviri servisi şu anda çalışmıyor; tekrar deneyin.',
  // Görüşme kayıtları (seçili kullanıcılar; Worker /admin/call-recordings/link)
  recordings_not_configured: 'Görüşme kaydı deposu sunucuda yapılandırılmamış.',
  invalid_recording_id: 'Geçersiz kayıt kimliği.',
  recording_not_found: 'Görüşme kaydı bulunamadı; listeyi yenileyin.',
  recording_not_ready: 'Kayıt henüz hazır değil; işlendikten sonra tekrar deneyin.',
  recording_file_missing: 'Kayıt dosyası depoda bulunamadı.',
  invalid_signature: 'Görüşme kaydı bağlantısının imzası geçersiz.',
  link_expired: 'Görüşme kaydı bağlantısının süresi doldu; tekrar deneyin.',
  invalid_filter: 'Geçersiz filtre seçimi.',
  storage_not_configured: 'Çeviri önbelleği sunucuda kapalı; çeviriler yalnızca bu oturum için tutulur.',  // Somut anahtarlardan sonra gelmeli: ham HTTP hatalarını Türkçeye çevirir.
  not_found: 'Bu özellik sunucuda hazır değil (worker veya migration henüz yayınlanmamış olabilir).',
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
  if (lower.includes('could not find the function')) {
    return 'Bu özellik henüz sunucuda hazır değil (migration uygulanmamış veya şema önbelleği tazelenmemiş).';
  }
  const known = Object.keys(ERROR_MESSAGES).find((key) => {
    return lower.includes(key) || lower.replace(/[\s-]+/g, '_').includes(key);
  });
  if (known) return ERROR_MESSAGES[known];
  return message || 'İşlem tamamlanamadı. Tekrar deneyin.';
}

interface AdminRpcError {
  code?: string | null;
  message?: string | null;
  name?: string;
  status?: number;
}

/** Sunucunun "istek oturumsuz geldi" anlamına gelen yanıtları. */
function isAuthSessionError(error: AdminRpcError | null): boolean {
  if (!error) return false;
  const code = (error.code ?? '').toLowerCase();
  const message = (error.message ?? '').toLowerCase();
  return (
    message.includes('not_authenticated') ||
    message.includes('jwt expired') ||
    message.includes('invalid jwt') ||
    code === 'pgrst301' ||
    code === 'pgrst303' ||
    code === '28000'
  );
}

/** Yenileme isteği ağ kesintisi/yeniden deneme hatasıyla mı kapandı? */
function isRetryableSessionError(error: AdminRpcError | null | undefined): boolean {
  if (!error) return false;
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) return true;
  return /fetch|network|abort|timeout|socket/.test((error.message ?? '').toLowerCase());
}

/**
 * Yönetici RPC çağrısı. Süresi dolmuş oturumda token yenileme isteği ağ
 * kesintisiyle yarıda kalırsa supabase-js isteği oturumsuz (anon) gönderir ve
 * sunucu `not_authenticated` döner. Bu durumda oturumu açıkça yenileyip isteği
 * bir kez tekrarlarız; yenileme yine ağ yüzünden olmadıysa "oturum yok"
 * yanılgısı yerine bağlantı uyarısı fırlatırız.
 */
export async function adminRpcCall(
  fn: string,
  args: Record<string, unknown> = {}
): Promise<{ data: unknown; error: AdminRpcError | null }> {
  let result: { data: unknown; error: AdminRpcError | null } = await supabase.rpc(fn, args);
  if (!result.error || !isAuthSessionError(result.error)) return result;

  const refreshed = await supabase.auth.refreshSession().catch(() => null);
  if (refreshed?.data?.session) {
    result = await supabase.rpc(fn, args);
    if (!result.error || !isAuthSessionError(result.error)) return result;
  } else if (isRetryableSessionError(refreshed?.error as AdminRpcError | null | undefined)) {
    throw new AdminApiError(
      'session_refresh_failed',
      'Oturum yenilenemedi. Bağlantınızı kontrol edip tekrar deneyin.'
    );
  }

  const { data: current, error: sessionError } = await supabase.auth.getSession().catch(() => ({
    data: { session: null },
    error: null,
  }));
  if (!current?.session && isRetryableSessionError(sessionError as AdminRpcError | null)) {
    throw new AdminApiError(
      'session_refresh_failed',
      'Oturum yenilenemedi. Bağlantınızı kontrol edip tekrar deneyin.'
    );
  }
  return result;
}

export async function adminRpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await adminRpcCall(fn, args);
  if (error) throw new AdminApiError(error.code ?? null, adminErrorMessage(error));
  return data as T;
}

/**
 * Yönetici Edge Function çağrısı. GoTrue admin API yalnızca sunucu anahtarıyla
 * kullanılabildiği için hesap açma işlemleri RPC değil fonksiyondur; fonksiyonun
 * JSON gövdesindeki hata kodu Türkçe mesaja çevrilir.
 */
export async function adminFunctionInvoke<T>(
  name: string,
  body: Record<string, unknown> = {}
): Promise<T> {
  let result: { data: T | null; error: unknown };
  try {
    result = await supabase.functions.invoke<T>(name, { body });
  } catch (caught) {
    throw new AdminApiError(null, adminErrorMessage(caught));
  }
  if (!result.error) return result.data as T;

  let code = '';
  const context = (result.error as {
    context?: { json?: () => Promise<unknown>; body?: unknown };
    message?: string;
  }).context;
  if (context?.json) {
    try {
      const parsed = (await context.json()) as { error?: string } | null;
      if (parsed?.error) code = String(parsed.error);
    } catch {
      // gövde okunamazsa mesaj dallanmasına düşülür
    }
  } else if (context?.body && typeof context.body === 'object' && 'error' in context.body) {
    code = String((context.body as { error?: unknown }).error ?? '');
  }
  if (!code) {
    const message = String((result.error as { message?: string }).message ?? '');
    if (/network request failed|failed to fetch|networkerror/i.test(message)) {
      throw new AdminApiError(null, adminErrorMessage(new Error(message)));
    }
    code = message;
  }
  throw new AdminApiError(code || null, adminErrorMessage({ message: code }));
}

export function newIdempotencyKey(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `mobile-${Date.now().toString(36)}-${random}`;
}

const ADMIN_API_URL = (process.env.EXPO_PUBLIC_MEDIA_API_URL ?? '').replace(/\/+$/, '');

export type AdminAuthAction = 'email' | 'recovery' | 'password';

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
  email?: string,
  password?: string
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
      body: JSON.stringify({ action, user_id: userId, reason, email, password }),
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

/**
 * Platform sağlığı ölçümünü media Worker'ındaki mevcut 5 dakikalık cron zinciri
 * üzerinden bir kez çalıştırır ("Şimdi Ölç"). Ağır sayımlar veritabanındaki
 * tek RPC'de koşar; mobil yalnızca sonucu okur. Yetki Worker'da admin_me +
 * platform.health ile yeniden doğrulanır.
 */
export async function adminPlatformHealthProbe(): Promise<{
  ok: boolean;
  elapsed_ms?: number;
  error?: string;
}> {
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
    res = await fetch(`${ADMIN_API_URL}/admin/platform-health/probe`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: '{}',
    });
  } catch {
    throw new AdminApiError(null, 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.');
  }

  const payload = (await res.json().catch(() => null)) as
    | { ok?: boolean; elapsed_ms?: number; error?: string }
    | null;
  if (!res.ok) {
    const code = payload?.error ?? null;
    if (code === 'not found') {
      throw new AdminApiError(code, 'Yönetim işlevi sunucuda henüz yayınlanmadı; güncelleme gerekli.');
    }
    throw new AdminApiError(code, adminErrorMessage(code ? new Error(code) : null));
  }
  return { ok: payload?.ok === true, elapsed_ms: payload?.elapsed_ms, error: payload?.error };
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
  /**
   * Yöneticide açıkça geri alınan izin/sekme anahtarları
   * (`admin_member_permission_denials`). Rol iznine rağmen kapalıdır;
   * sekme kapıları `useAdminTabGate` bunu okur. Göç öncesi tanım: alan yok.
   */
  denied_permissions?: string[];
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
  /** Uygulamada görünen 10 haneli hesap numarası. */
  public_id?: string | null;
  /** Ad soyad; profil tek başına adı yoksa boş gelir. */
  full_name?: string | null;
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
    /** Yalnızca serbest ödeme türünde dolu olan kullanıcı beyanı. */
    payout_details?: string | null;
    iban_last4: string | null;
    account_last4: string | null;
    /** Kripto varışlarında dolar; kazanç birimi yine USD'dir. */
    asset?: string | null;
    network?: string | null;
    address?: string | null;
    crypto_last4?: string | null;
    crypto_confirmed_at?: string | null;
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
  android_visible: boolean;
  ios_visible: boolean;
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

/**
 * Görüşme sırasında satın alınan coin paketleri (20270413000000_call_package_sales.sql).
 * `admin_call_package_sales_list` çıktısı: alıcı (ödemeyi yapan) ve satışı yaptıran
 * görüşme tarafı (host). Özet yalnızca canlı ortamda ödenmiş satışları sayar.
 */
export interface CallPackageSaleRow {
  id: string;
  payment_id: string;
  call_id: string;
  status: string;
  environment: string;
  provider: string | null;
  provider_payment_id: string | null;
  payment_method: string | null;
  package_id: string | null;
  package_code: string;
  package_name: string | null;
  base_coins: number;
  bonus_coins: number;
  total_coins: number;
  amount_minor: number;
  currency: string;
  buyer_id: string;
  buyer_username: string | null;
  buyer_country: string | null;
  buyer_avatar_url: string | null;
  host_id: string;
  host_username: string | null;
  host_country: string | null;
  host_avatar_url: string | null;
  host_agency_name: string | null;
  call_price_per_minute: number | null;
  call_status: string | null;
  call_answered_at: string | null;
  call_ended_at: string | null;
  call_duration_seconds: number | null;
  created_at: string;
  paid_at: string | null;
}

export interface CallPackageSalesSummary {
  paid_count: number;
  paid_amount_minor: number;
  paid_coins: number;
  currency: string;
}

export interface CallPackageSalesPage extends Paged<CallPackageSaleRow> {
  summary: CallPackageSalesSummary;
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
  content_type?: string | null;
  content_id?: string | null;
  content_status?: string | null;
  content_preview?: string | null;
  has_snapshot?: boolean;
  snapshot_type?: string | null;
  priority?: string | null;
  due_at?: string | null;
  first_response_at?: string | null;
}

/** Şikayet anlık görüntüsünde saklanan profil kartı. */
export interface AdminReportSnapshotSubject {
  user_id?: string | null;
  username?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
  country_code?: string | null;
  bio?: string | null;
  identity_verified?: boolean;
  is_publisher?: boolean;
  public_id?: number | string | null;
  created_at?: string | null;
}

export interface AdminReportSnapshotMedia {
  kind?: string | null;
  url?: string | null;
  thumb_url?: string | null;
  file_name?: string | null;
  content_type?: string | null;
  width?: number | null;
  height?: number | null;
  duration_ms?: number | null;
}

export interface AdminReportSnapshotScreenshot {
  url: string;
  width?: number | null;
  height?: number | null;
  label?: string | null;
}

export interface AdminReportSnapshotChatLine {
  sender_id?: string | null;
  sender_name?: string | null;
  body?: string;
  at?: string | null;
  kind?: string | null;
}

export interface AdminReportSnapshotEvidence {
  surface?: string | null;
  platform?: string | null;
  app_version?: string | null;
  note?: string | null;
  screenshots?: AdminReportSnapshotScreenshot[];
  chat?: AdminReportSnapshotChatLine[];
}

/** Şikayet açıldığı anda içeriğin ve delillerin değişmez kopyası. */
export interface AdminReportSnapshot {
  version?: number;
  type?: string;
  captured_at?: string | null;
  preview?: string | null;
  subject?: AdminReportSnapshotSubject | null;
  evidence?: AdminReportSnapshotEvidence | null;
  text?: string | null;
  status?: string | null;
  created_at?: string | null;
  media?: AdminReportSnapshotMedia[] | null;
  context?: Record<string, unknown> | null;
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
    /** Uygulamanın açılacağı ekran (bkz. features/appLaunch/catalog.ts). */
    app_launch_screen: AppLaunchKey;
    app_launch_fallback_screen: AppLaunchKey;
    app_launch_mode: AppLaunchMode;
    /** Güncelleme kapısı (bkz. features/appUpdate/config.ts). */
    min_supported_version: string;
    update_note_tr: string | null;
    update_note_en: string | null;
    update_gate_platform: string;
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
    payout_cadence: 'weekly' | 'monthly';
    payout_weekday: number;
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
  content_snapshot?: AdminReportSnapshot | null;
}

/** Şikayet listesi/detayındaki taraf kartı (`admin_report_people`). */
export interface ReportPerson {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  avatar_character?: AvatarCharacterConfig | null;
  country_code: string | null;
  account_status: string | null;
  account_status_label: string | null;
  deleted: boolean;
  banned: boolean;
  identity_verified: boolean;
  is_publisher: boolean;
}

/**
 * Şikayet sayfasındaki tüm taraflar (şikayet eden/edilen, anlık görüntü
 * sahibi) için tek çağrıda profil kartları. RPC henüz sunucuda yoksa hata
 * fırlatır; çağıran taraf kullanıcı adı metnine geri düşer.
 */
export async function adminReportPeople(userIds: string[]): Promise<Record<string, ReportPerson>> {
  const unique = Array.from(new Set(userIds.filter((id): id is string => Boolean(id)))).slice(0, 200);
  if (unique.length === 0) return {};
  const result = await adminRpc<{ people?: ReportPerson[] }>('admin_report_people', { p_user_ids: unique });
  const map: Record<string, ReportPerson> = {};
  for (const person of result?.people ?? []) {
    if (person && person.user_id) map[person.user_id] = person;
  }
  return map;
}

// ---------------------------------------------------------------------------
// Şikayet mahkemesi (20270230993000_report_outcome_and_court.sql)
//   report_court_open   → şikayet için oda açar (admin + şikayetçi + şikayet edilen)
//   admin_report_court  → mahkeme ekranının tek çağrısı (mahkeme + oda + şikayet + yetki)
//   report_court_action → ban | delete_account | close | delete_chat
// ---------------------------------------------------------------------------

export type ReportCourtStatus = 'open' | 'closed' | 'deleted';

export interface ReportCourtInfo {
  id: string;
  report_id: string | null;
  conversation_id: string | null;
  reporter_id: string;
  reported_user_id: string;
  opened_by: string | null;
  status: ReportCourtStatus;
  opened_at: string | null;
  closed_at: string | null;
  deleted_at: string | null;
  ban_applied_at: string | null;
  reported_banned: boolean;
}

export interface ReportCourtReportSummary {
  id: string;
  status: string;
  reason: string;
  details: string | null;
  created_at: string;
  resolution: string | null;
  admin_note: string | null;
  reporter_id: string;
  reported_user_id: string;
  reporter_username: string | null;
  reported_username: string | null;
}

export interface ReportCourtView {
  court: ReportCourtInfo;
  room: Record<string, unknown> | null;
  report: ReportCourtReportSummary | null;
  can: { manage_users: boolean; delete_users: boolean };
  now: string;
}

export interface ReportCourtOpenResult {
  court_id: string;
  conversation_id: string;
  report_id: string;
  reporter_id: string;
  reported_user_id: string;
  reused: boolean;
  created: boolean;
  status: ReportCourtStatus;
}

export type ReportCourtActionKind = 'ban' | 'delete_account' | 'close' | 'delete_chat';

export interface ReportCourtActionResult {
  action: ReportCourtActionKind;
  conversation_id: string;
  reported_user_id?: string;
  banned?: boolean;
  permanent?: boolean;
  suspended_until?: string | null;
  notified?: boolean;
  deleted?: boolean;
  archive_id?: string | null;
  closed?: boolean;
  already?: boolean;
}

/** Şikayet için mahkeme odasını açar; açık mahkeme varsa aynı odaya döner. */
export async function reportCourtOpen(reportId: string): Promise<ReportCourtOpenResult> {
  return adminRpc<ReportCourtOpenResult>('report_court_open', { p_report_id: reportId });
}

/** Yönetici mahkeme ekranı: mahkeme, oda, şikayet ve yetki özeti. */
export async function adminReportCourt(conversationId: string): Promise<ReportCourtView> {
  return adminRpc<ReportCourtView>('admin_report_court', { p_conversation_id: conversationId });
}

/** Mahkeme işlemi: ban (süre + gerekçe), hesabı sil (süper yönetici), kapat, sohbeti sil. */
export async function reportCourtAction(
  conversationId: string,
  action: ReportCourtActionKind,
  reason?: string | null,
  durationHours?: number | null
): Promise<ReportCourtActionResult> {
  return adminRpc<ReportCourtActionResult>('report_court_action', {
    p_conversation_id: conversationId,
    p_action: action,
    p_reason: reason?.trim() ? reason.trim() : null,
    p_duration_hours: durationHours ?? null,
  });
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
  updated?: boolean;
  pending?: boolean;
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

/** `admin_list_stories` satırı; medya önizlemeleri Worker'ın genel adresleridir. */
export interface AdminStoryRow {
  id: string;
  user_id: string;
  username: string | null;
  avatar_url: string | null;
  caption: string | null;
  status: string;
  review_safe: boolean | null;
  report_count: number;
  created_at: string;
  expires_at: string;
  expired: boolean;
  removed_at: string | null;
  removal_reason: string | null;
  country_code: string | null;
  location_label: string | null;
  like_count: number;
  reply_count: number;
  view_count: number;
  media_count: number;
  media: Array<{ kind: string; url: string; thumb_url: string | null; duration_ms: number | null }>;
}

/** `story_client_settings` / `admin_update_story_settings` dönüşü. */
export interface AdminStorySettings {
  enabled: boolean;
  max_segments: number;
  image_ms: number;
  max_video_seconds: number;
  max_image_bytes: number;
  max_video_bytes: number;
  daily_limit: number;
  link_allowed: boolean;
  location_allowed: boolean;
  ttl_hours: number;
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

export interface AdminBroadcasterLevelRow {
  code: string;
  name: Record<string, string>;
  min_call_minutes: number;
  min_active_days: number;
  sort_order: number;
  is_active: boolean;
  reached_count?: number;
  current_count?: number;
}

export interface AdminBroadcasterLevelOverview {
  levels: AdminBroadcasterLevelRow[];
  broadcaster_count: number;
  leveled_count: number;
  total_minutes: number;
  total_active_days: number;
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
  /** Rol ∪ kişisel küme (birleşik, eskisi gibi). */
  permissions: string[];
  /** Yalnız kişisel atanan izinler (rolün verdikleri hariç). */
  member_permissions?: string[];
  /** Üyeliğindeki rolün varsayılan izinleri. */
  role_permissions?: string[];
  /** Bu kişiden açıkça geri alınan anahtarlar (özellik + sekme). */
  denied?: string[];
}

export interface AdminPermissionCatalogRow {
  permission: string;
  description: string | null;
}

/**
 * İzin kataloğu (RLS: oturum açmış herkes salt okunur). Editörde rol/sekme
 * dışı katalog izinlerini de gösterebilmek için çekilir; `.tab.` anahtarları
 * sekme şeritlerinde temsil edildiği için UI'da süzülür.
 */
export async function adminPermissionCatalog(): Promise<AdminPermissionCatalogRow[]> {
  const { data, error } = await supabase
    .from('admin_permissions_catalog')
    .select('permission, description')
    .order('permission');
  if (error) throw new AdminApiError(error.code ?? 'catalog_failed', error.message);
  return (data ?? []) as AdminPermissionCatalogRow[];
}


// ---------------------------------------------------------------------------
// Resmî Sigo hesabı — ortak gelen kutusu
// (supabase/migrations/20270228670000_official_inbox.sql)
// ---------------------------------------------------------------------------
export interface OfficialInboxStats {
  threads: number;
  inbound: number;
  unread: number;
  unread_threads: number;
  last_inbound_at: string | null;
}

export interface OfficialInboxRow {
  conversation_id: string;
  peer_user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  gender: string | null;
  country_code: string | null;
  account_status: string | null;
  is_online: boolean;
  last_seen_at: string | null;
  inbound_count: number;
  unread_count: number;
  last_inbound_at: string | null;
  last_reply_at: string | null;
  last_message_at: string | null;
  last_preview: string | null;
  waiting: boolean;
  total: number;
}

export interface OfficialThreadAttachment {
  kind: string;
  url: string;
  file_name: string | null;
  width: number | null;
  height: number | null;
}

export interface OfficialThreadMessage {
  message_id: string;
  conversation_id: string;
  sender_id: string;
  is_from_official: boolean;
  body: string | null;
  kind: string;
  gift: { name?: string | null; coins?: number | null } | null;
  created_at: string;
  edited_at: string | null;
  deleted_for_all: boolean;
  reply_to_body: string | null;
  attachments: OfficialThreadAttachment[] | null;
  is_read: boolean;
  peer_user_id: string | null;
  peer_username: string | null;
  peer_first_name: string | null;
  peer_last_name: string | null;
  peer_avatar_url: string | null;
  peer_gender: string | null;
  peer_country_code: string | null;
  peer_account_status: string | null;
  peer_is_online: boolean;
  peer_last_seen_at: string | null;
}

export interface OfficialReplyResult {
  message_id: string;
  conversation_id: string;
  target_user_id: string;
  target_username: string;
}

/** Resmî Sigo hesabından bir kullanıcıya ilk/manuel mesaj (admin_send_official_message). */
export interface OfficialSendMessageResult {
  message_id: string | null;
  conversation_id: string | null;
  target_user_id: string;
  target_username: string | null;
}

/**
 * Şikayet ekranından tarafla iletişim: kullanıcıya @sigo resmî hesabından DM
 * gönderir. Kullanıcı yanıtı Destek > @sigo gelen kutusuna düşer.
 */
export function adminSendOfficialMessage(
  targetUserId: string,
  body: string
): Promise<OfficialSendMessageResult> {
  return adminRpc<OfficialSendMessageResult>('admin_send_official_message', {
    p_target_user_id: targetUserId,
    p_body: body,
  });
}

// ---------------------------------------------------------------------------
// Resmî Sigo hesabı — toplu mesaj kampanyaları
// (supabase/migrations/20270228680000_official_broadcast.sql)
// ---------------------------------------------------------------------------
export type OfficialBroadcastAudience = 'all' | 'segment' | 'selected';

export interface OfficialBroadcastEstimate {
  total: number;
  eligible: number;
  skipped: number;
  reasons: Record<string, number>;
}

export interface OfficialBroadcastCreated {
  broadcast_id: string;
  total: number;
  pending: number;
  skipped: number;
}

export interface OfficialBroadcastRun {
  broadcast_id: string;
  status: string;
  processed: number;
  batch_sent: number;
  batch_skipped: number;
  batch_failed: number;
  sent: number;
  skipped: number;
  failed: number;
  pending: number;
}

/** Resmî toplu mesaj kampanyası ekleri (resim/video) — 20270320000000. */
export interface OfficialBroadcastAttachment {
  kind: string;
  url: string;
  storage_key?: string | null;
  file_name?: string | null;
  content_type?: string | null;
  size_bytes?: number | null;
  duration_ms?: number | null;
  width?: number | null;
  height?: number | null;
}

export interface OfficialBroadcastCampaign {
  id: string;
  label: string | null;
  /** Ekli (resim/video) kampanyalarda metin boş olabilir. */
  body: string | null;
  audience: OfficialBroadcastAudience;
  /** `genders` dizisi (kadınlara/erkeklere) dahil filtre yükü. */
  filters: Record<string, unknown> | null;
  status: 'draft' | 'running' | 'done' | 'cancelled' | 'failed';
  total: number;
  sent: number;
  skipped: number;
  failed: number;
  pending: number;
  creator_username: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  attachments: OfficialBroadcastAttachment[] | null;
}

export interface OfficialBroadcastRecipient {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  status: string;
  reason: string | null;
  sent_at: string | null;
  conversation_id: string | null;
  total: number;
}

export interface OfficialBroadcastTarget {
  user_id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  status: string;
  language: string | null;
}

// ---------------------------------------------------------------------------
// Birleşik destek gelen kutusu — @sigo sohbetleri + destek talepleri
// (supabase/migrations/20270228710000_support_unified_inbox.sql)
// ---------------------------------------------------------------------------
export type SupportThreadKind = 'official' | 'ticket';

export interface SupportInboxRow {
  kind: SupportThreadKind;
  id: string;
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  gender: string | null;
  country_code: string | null;
  account_status: string | null;
  is_online: boolean;
  last_seen_at: string | null;
  subject: string | null;
  category: string | null;
  ticket_status: string | null;
  assigned_to: string | null;
  assigned_username: string | null;
  is_vip: boolean;
  priority: boolean;
  inbound_count: number;
  unread_count: number;
  message_count: number;
  last_inbound_at: string | null;
  last_reply_at: string | null;
  last_message_at: string | null;
  last_preview: string | null;
  waiting: boolean;
  total: number;
}

export interface SupportInboxStats {
  threads: number;
  inbound: number;
  unread: number;
  waiting_threads: number;
  tickets: number | null;
  tickets_open: number | null;
  tickets_active: number | null;
  tickets_waiting: number | null;
  last_inbound_at: string | null;
}

/** admin_support_peer: sohbet başlığındaki künye kartı. */
export interface SupportPeer {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  gender: string | null;
  country_code: string | null;
  language: string | null;
  account_status: string | null;
  role: string | null;
  is_admin: boolean;
  created_at: string | null;
  last_seen_at: string | null;
  is_online: boolean;
  identity_verified: boolean;
  discoverable: boolean;
  email: string | null;
  total_purchased_coins: number;
  level: { code: string; name: Record<string, string>; sort_order: number } | null;
  next_level: { code: string; min_total_coins: number; coins_to_next: number } | null;
  wallet: { purchased_coins: number; bonus_coins: number; total_coins: number } | null;
  vip: { active: boolean; expires_at: string | null } | null;
  counts: {
    posts: number;
    friends: number;
    tickets: number;
    tickets_open: number;
    official_threads: number;
  } | null;
}

/** admin_user_dossier: destek sohbetindeki "Kullanıcı bilgileri" dosyası. */
export interface SupportDossierSession {
  id: string;
  source: string;
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  app_version: string | null;
  browser: string | null;
  entry_page: string | null;
  current_page: string | null;
  country: string | null;
  city: string | null;
  started_at: string;
  last_seen_at: string;
  ended_at: string | null;
  is_active: boolean;
  abrupt: boolean;
}

export interface SupportDossierPage {
  name: string;
  page: string | null;
  source: string;
  created_at: string;
  duration_ms: number | null;
}

export interface SupportDossierAction {
  name: string;
  page: string | null;
  source?: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface SupportDossierReport {
  id: string;
  reason: string;
  details: string | null;
  status: string;
  priority: string | null;
  created_at: string;
  counterpart_user_id: string;
  counterpart_username: string;
  content_type: string | null;
  content_id: string | null;
  content_preview: string | null;
  resolution: string | null;
  resolved_at: string | null;
}

export interface SupportDossierScreenshot {
  surface: string;
  platform: string;
  protection_state: string;
  live_call: boolean;
  target_username: string | null;
  app_version: string | null;
  created_at: string;
}

export interface SupportDossier extends SupportPeer {
  permissions: { activity: boolean; reports: boolean; email: boolean };
  client: {
    platform: string | null;
    os_name: string | null;
    os_version: string | null;
    device_model: string | null;
    app_version: string | null;
    browser: string | null;
    first_seen_at: string | null;
    last_seen_at: string | null;
  } | null;
  activity: {
    sessions: SupportDossierSession[];
    pages: SupportDossierPage[];
    actions: SupportDossierAction[];
    failures: SupportDossierAction[];
    latest_session_id: string | null;
    latest_events: {
      id: number;
      type: string;
      name: string;
      page: string | null;
      duration_ms: number | null;
      metadata: Record<string, unknown> | null;
      created_at: string;
    }[];
    crash: {
      suspected: boolean;
      abrupt_sessions_24h: number;
      abrupt_sessions_total: number;
      failure_actions_24h: number;
      open_sessions: number;
      last_abrupt_at: string | null;
      last_failure_action: SupportDossierAction | null;
    };
  } | null;
  reports: { filed: SupportDossierReport[]; against: SupportDossierReport[] } | null;
  screenshots: SupportDossierScreenshot[] | null;
}

export interface SupportTicketDetail {
  ticket: {
    id: string;
    user_id: string;
    category: string;
    subject: string;
    status: string;
    assigned_to: string | null;
    last_message_at: string;
    created_at: string;
    updated_at: string;
    closed_at: string | null;
    username: string;
    country_code: string | null;
    assigned_username: string | null;
    email: string | null;
    is_vip: boolean;
    priority: boolean;
  };
  messages: Array<{
    id: string;
    author_id: string | null;
    author_role: string;
    author_username: string | null;
    body: string | null;
    created_at: string;
    attachments: OfficialThreadAttachment[] | null;
    deleted_at?: string | null;
    deleted_for_all?: boolean | null;
  }>;
}

export interface SupportAssignee {
  user_id: string;
  username: string;
  role: string;
}

/** Worker'ın MESSAGE_TRANSLATION_LANGUAGES listesiyle birebir aynı. */
export const SUPPORT_TRANSLATION_LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'tr', label: 'Türkçe' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fil', label: 'Filipino' },
  { code: 'ko', label: '한국어' },
  { code: 'zh', label: '中文' },
  { code: 'ar', label: 'العربية' },
  { code: 'pt', label: 'Português' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ja', label: '日本語' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'ru', label: 'Русский' },
  { code: 'id', label: 'Bahasa Indonesia' },
  { code: 'th', label: 'ไทย' },
  { code: 'ms', label: 'Bahasa Melayu' },
  { code: 'fa', label: 'فارسی' },
];

export interface SupportTranslationResult {
  language: string;
  translations: Record<string, string>;
  cached: number;
  translated?: number;
  failed?: number;
}

/**
 * Destek/@sigo balonlarını yöneticinin diline çevirir. Çeviri sunucuda
 * (mesaj + kaynak özet + dil) ile saklanır; aynı balon yeniden çevrilmez.
 */
export async function translateSupportMessages(input: {
  kind: SupportThreadKind;
  language: string;
  items: Array<{ id: string; text: string }>;
  refresh?: boolean;
}): Promise<SupportTranslationResult> {
  try {
    return await mediaApiFetch<SupportTranslationResult>('/admin/translations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
  } catch (error) {
    if (!isMissingWorkerRoute(error)) throw error;
    return translateSupportFallback(input);
  }
}
/** Birleşik destek / Fastcoin sohbetinden tek mesajı yönetici olarak herkes için siler. */
export type AdminInboxKind = SupportThreadKind | 'fastcoin';

export interface AdminInboxDeleteResult {
  ok: boolean;
  kind: AdminInboxKind;
  message_id: string;
  ticket_id?: string;
  conversation_id?: string;
  already_deleted?: boolean;
}

export function adminInboxDeleteMessage(input: {
  kind: AdminInboxKind;
  targetId: string;
  messageId: string;
  reason?: string | null;
}): Promise<AdminInboxDeleteResult> {
  return adminRpc<AdminInboxDeleteResult>('admin_inbox_delete_message', {
    p_kind: input.kind,
    p_target_id: input.targetId,
    p_message_id: input.messageId,
    p_reason: input.reason ?? null,
  });
}


/** Yayındaki worker eskiyse 404/“not found” döner; yeni rota bunu kaldırıncaya dek yedek yol kullanılır. */
function isMissingWorkerRoute(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || /not\s*found/i.test(error.message));
}

/**
 * Yedek çeviri hattı: uygulamanın normal mesaj çevirisi (/messages/translate)
 * üzerinden çevirir. Sunucu tarafı destek önbelleği kullanılamaz, bu yüzden
 * sonuçlar yalnızca bellekte tutulur. `admin: true` bayrağı eski worker
 * sürümleriyle uyumluluk için gönderilir; günlük kullanıcı çeviri kotası
 * kaldırıldığı için yeni worker bu alanı yok sayar. Worker yayınlandığında bu
 * yol hiç devreye girmez.
 */
async function translateSupportFallback(input: {
  kind: SupportThreadKind;
  language: string;
  items: Array<{ id: string; text: string }>;
}): Promise<SupportTranslationResult> {
  const queue = input.items.filter(
    (item) => item.text.trim().length > 0 && item.text.trim().length <= 2000
  );
  const translations: Record<string, string> = {};
  let failed = 0;
  let cursor = 0;

  const drain = async () => {
    while (cursor < queue.length) {
      const item = queue[cursor];
      cursor += 1;
      try {
        const data = await mediaApiFetch<{ translation?: string }>('/messages/translate', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text: item.text.trim(), target: input.language, admin: true }),
        });
        if (data.translation) translations[item.id] = data.translation;
        else failed += 1;
      } catch {
        failed += 1;
      }
    }
  };

  await Promise.all([drain(), drain()]);

  if (Object.keys(translations).length === 0 && failed > 0) {
    throw new ApiError('translation_unavailable', 502);
  }
  return {
    language: input.language,
    translations,
    cached: 0,
    translated: Object.keys(translations).length,
    failed,
  };
}

/* ── Sohbet Denetimi (salt okunur) ───────────────────────────────────────────
 * Sunucu sözleşmesi: 20270230860000_admin_chat_audit_v2.sql
 * `admin_chat_conversations` bir kullanıcının tüm sohbetlerini listeler,
 * `admin_get_chat_conversation` sohbeti mesajlarıyla döner. İkisi de
 * `chats.view` yetkisi ister; sohbet açılışı denetim kaydına yazılır.
 */

export interface AdminChatParticipant {
  id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  status: string | null;
  role?: string | null;
  banned_at?: string | null;
  left_at?: string | null;
  joined_at?: string | null;
}

export interface AdminChatRiskBadge {
  term: string;
  severity: number;
  category: string;
}

export interface AdminChatMediaCounts {
  image: number;
  video: number;
  audio: number;
  file: number;
}

/** Arama veya riskli kelime filtresinde sohbet içindeki eşleşen mesaj özeti. */
export interface AdminChatSearchMatch {
  message_id: string;
  body: string | null;
  created_at: string;
  sender_id: string;
  sender_username: string | null;
  sender_first_name: string | null;
  sender_last_name: string | null;
}

export interface AdminChatRow {
  id: string;
  kind: string;
  title: string | null;
  avatar_url: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_kind: string | null;
  created_at: string;
  risk_max: number;
  risk_hits: number;
  member_count: number;
  message_count: number;
  media_count: number;
  media_counts: AdminChatMediaCounts;
  participants: AdminChatParticipant[];
  risk_terms: AdminChatRiskBadge[];
  search_hits?: number;
  search_match?: AdminChatSearchMatch | null;
  risk_match?: AdminChatSearchMatch | null;
}

export interface AdminChatListResponse {
  total: number;
  limit: number;
  offset: number;
  rows: AdminChatRow[];
  user: AdminChatParticipant | null;
}

export interface AdminChatAttachment {
  id: string;
  kind: string;
  url: string;
  file_name: string | null;
  content_type: string | null;
  size_bytes: number | null;
  duration_ms: number | null;
  width: number | null;
  height: number | null;
  metadata?: Record<string, unknown> | null;
}

export interface AdminChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  sender_username: string | null;
  sender_first_name: string | null;
  sender_last_name: string | null;
  sender_avatar_url: string | null;
  sender_status: string | null;
  kind: string;
  body: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  deleted_for_all: boolean;
  deleted_by_moderator: boolean;
  reply_to_id: string | null;
  reply_to_body: string | null;
  reply_to_sender_username: string | null;
  forwarded_from: string | null;
  sent_as_agency: string | null;
  gift: Record<string, unknown> | null;
  call: Record<string, unknown> | null;
  attachments: AdminChatAttachment[];
  risk_terms: AdminChatRiskBadge[];
}

export interface AdminChatConversationDetail {
  id: string;
  kind: string;
  title: string | null;
  avatar_url: string | null;
  created_at: string;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_kind: string | null;
  owner_user_id: string | null;
  agency_id: string | null;
  is_platform: boolean;
  archived_at: string | null;
  message_count: number;
  media_count: number;
  media_counts: AdminChatMediaCounts;
  risk_max: number;
  risk_hits: number;
  risk_terms: AdminChatRiskBadge[];
}

export interface AdminChatDetailResponse {
  conversation: AdminChatConversationDetail;
  participants: AdminChatParticipant[];
  messages: AdminChatMessage[];
  has_more: boolean;
  next_before: string | null;
  next_before_id: string | null;
  total_messages: number;
}

/**
 * Sohbet listesi (salt okunur, `chats.view`). `userId` verilmezse tüm sohbetler
 * son mesaja göre yeniden eskiye döner; `search` isim, kullanıcı adı, mesaj
 * metni ve sohbet ID'sinde arar (en az 2 karakter); `mediaKind` listeyi yalnızca
 * o tür ek içeren sohbetlerle sınırlar (görsel/video karışmaz).
 */
export function adminChatConversations(input: {
  userId?: string | null;
  search?: string | null;
  mediaKind?: 'image' | 'video' | 'audio' | 'file' | 'other' | null;
  kind?: string | null;
  sort?: 'recent' | 'oldest' | 'risk';
  limit?: number;
  offset?: number;
}): Promise<AdminChatListResponse> {
  const search = input.search?.trim() ?? '';
  return adminRpc<AdminChatListResponse>('admin_chat_conversations', {
    p_search: search.length >= 2 ? search : null,
    p_user_id: input.userId ?? null,
    p_kind: input.kind ?? null,
    p_media_kind: input.mediaKind ?? null,
    p_sort: input.sort ?? 'recent',
    p_limit: input.limit ?? 25,
    p_offset: input.offset ?? 0,
  });
}

/** Tek sohbetin mesajları (`chats.view`); p_before ile daha eski sayfa çekilir. */
export function adminGetChatConversation(
  conversationId: string,
  input: { before?: string | null; beforeId?: string | null; limit?: number } = {}
): Promise<AdminChatDetailResponse> {
  return adminRpc<AdminChatDetailResponse>('admin_get_chat_conversation', {
    p_conversation_id: conversationId,
    p_before: input.before ?? null,
    p_before_id: input.beforeId ?? null,
    p_limit: input.limit ?? 60,
  });
}

// ---------------------------------------------------------------------------
// Sakıncalı Platform Yönlendirmesi (admin_platform_invites / admin_call_chat_log)
// ---------------------------------------------------------------------------

export interface AdminPlatformInviteTerm {
  term: string;
  severity: number;
}

export interface AdminPlatformInviteRow {
  source: 'message' | 'call';
  ref_id: string;
  conversation_id: string | null;
  call_id: string | null;
  sender_id: string;
  sender_username: string | null;
  sender_first_name: string | null;
  sender_last_name: string | null;
  sender_avatar_url: string | null;
  body: string;
  message_at: string;
  flagged_at: string;
  max_severity: number;
  terms: AdminPlatformInviteTerm[];
}

export interface AdminPlatformInvitesResponse {
  total: number;
  counts: { message: number; call: number; total: number };
  limit: number;
  offset: number;
  rows: AdminPlatformInviteRow[];
}

export interface AdminCallChatMessage {
  id: string;
  sender_id: string;
  sender_username: string | null;
  sender_first_name: string | null;
  sender_last_name: string | null;
  sender_avatar_url: string | null;
  body: string;
  created_at: string;
  flags: AdminPlatformInviteTerm[];
}

export interface AdminCallChatLogResponse {
  call: {
    id: string;
    room_name: string;
    status: string | null;
    caller_id: string;
    callee_id: string;
    created_at: string;
    answered_at: string | null;
    ended_at: string | null;
    duration_seconds: number | null;
    end_reason: string | null;
  };
  messages: AdminCallChatMessage[];
}

/**
 * Telegram / WhatsApp / Instagram / telefon numarası / kullanıcı adı gibi
 * platform dışı davet tespitleri (`chats.view`). Mesajlarda sunucu mesaj
 * yazılırken otomatik taranır; arama içi sohbet yeni sürüm istemciyle
 * kaydedilir. `source` 'message' | 'call' ile süzülür, `search` en az 2
 * karakterde kelime/metin/kullanıcı adında arar.
 */
export function adminPlatformInvites(input: {
  source?: 'message' | 'call' | null;
  search?: string | null;
  from?: string | null;
  to?: string | null;
  limit?: number;
  offset?: number;
}): Promise<AdminPlatformInvitesResponse> {
  const search = input.search?.trim() ?? '';
  return adminRpc<AdminPlatformInvitesResponse>('admin_platform_invites', {
    p_source: input.source ?? null,
    p_search: search.length >= 2 ? search : null,
    p_from: input.from ?? null,
    p_to: input.to ?? null,
    p_limit: input.limit ?? 25,
    p_offset: input.offset ?? 0,
  });
}

/** Bir aramadaki TÜM sohbet yazıları (işaretliler vurgulu), salt okunur. */
export function adminCallChatLog(callId: string): Promise<AdminCallChatLogResponse> {
  return adminRpc<AdminCallChatLogResponse>('admin_call_chat_log', {
    p_call_id: callId,
  });
}
