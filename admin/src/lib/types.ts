export type AdminRole = 'super_admin' | 'admin' | 'finance' | 'moderator' | 'support';

export interface AdminMe {
  user_id: string;
  role: AdminRole;
  active: boolean;
  mfa_required: boolean;
  display_name: string | null;
  username: string;
  avatar_url: string | null;
  email: string | null;
  status: string;
  permissions: string[];
}

export interface Paged<T> {
  total: number;
  limit: number;
  offset: number;
  rows: T[];
}

export interface SeriesPoint {
  date: string;
  signups?: number;
  calls?: number;
  sales_minor?: number;
  spent_coins?: number;
  commission_minor?: number;
}

export const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Süper Admin',
  admin: 'Admin',
  finance: 'Finans Yöneticisi',
  moderator: 'Moderatör',
  support: 'Destek Yetkilisi',
};

export const PERMISSION_LABELS: Record<string, string> = {
  'dashboard.view': 'Dashboard görünümü',
  'platform.health': 'Platform sağlığı, kota ve saldırı riski paneli',
  'users.view': 'Kullanıcı görünümü',
  'users.email.view': 'E-posta görünümü',
  'users.mail.send': 'Kullanıcılara e-posta gönderme',
  'users.manage': 'Kullanıcı yönetimi (ban/askı/kısıtlama)',
  'users.warn': 'Kullanıcıya yönetici uyarısı gönderme (hesap durumunu değiştirmeden)',
  'users.info_requests.view': 'Kimlik/banka taleplerini maskeli listeleme',
  'users.info_requests.manage': 'Kimlik/banka talebi açma, inceleme ve ham beyan okuma',
  'users.wallet_documents.manage':
    'Kullanıcı cüzdanına ödeme dekontu, gönderim belgesi veya resmî belge ekleme ve silme',
  'users.info_requests.fields': 'Bilgi talebi alan/bölüm kataloğunu canlı yönetme',
  'calls.view': 'Görüşme metaverisi',
  'call_sales.view': 'Görüşme içi paket satışları görünümü (alıcı, satışı yaptıran taraf, tutar)',
  'chats.view': 'Sohbet denetimi (tüm kullanıcı sohbetleri, salt okunur)',
  'coin_packages.view': 'Paket görünümü',
  'coin_packages.manage': 'Paket yönetimi',
  'campaigns.view': 'Kampanya tıklamaları ve kampanyadan satın alanlar görünümü',
  'campaigns.manage': 'Kampanya yönetimi',
  'tasks.view': 'Görev görünümü',
  'tasks.manage': 'Görev yönetimi',
  'finance.view': 'Finans görünümü',
  'finance.center.view': 'Finansal Kontrol Merkezi görünümü',
  'finance.center.export': 'Finansal rapor dışa aktarma / PDF',
  'finance.center.manage': 'Finansal kontrol yönetimi (ücret, kapanış, ayar)',
  'finance.settings': 'Finans parametreleri',
  'finance.adjust': 'Coin düzeltmesi',
  'earnings.view': 'Kazanç görünümü',
  'withdrawals.view': 'Çekim görünümü',
  'withdrawals.manage': 'Çekim kararları',
  'kyc.view': 'KYC görünümü',
  'kyc.review': 'KYC kararı',
  'publishers.view': 'Sigo yayıncıları: başvuru, fotoğraf ve makbuz görüntüleme',
  'publishers.manage': 'Sigo yayıncıları: inceleme, onay ve yayıncılığı sonlandırma',
  'publishers.finance': 'Sigo yayıncıları: ödeme gönderme ve itiraz sonuçlandırma',
  'sellers.view': 'Yetkili satıcı hesapları görünümü (gelen kutusu, siparişler)',
  'sellers.reply': 'Yetkili satıcı adına mesaj yanıtlama',
  'sellers.orders': 'Yetkili satıcı siparişlerini onaylama ve coin yükleme',
  'sellers.manage': 'Yetkili satıcı oluşturma, ekip/paket/ödeme ve tanıtım yönetimi',
  'reports.view': 'Şikayet görünümü',
  'reports.manage': 'Şikayet kararı',
  'private_photos.delete': 'Özel fotoğraf ilanı silme (kullanıcı erişimini kapatma)',
  'support.view': 'Destek görünümü',
  'support.manage': 'Destek yönetimi',
  'localization.view': 'Ülke/dil görünümü',
  'localization.manage': 'Ülke/dil yönetimi',
  'settings.view': 'Ayar görünümü',
  'settings.manage': 'Ayar yönetimi',
  'features.manage': 'Özellik kontrolü',
  'layout.view': 'Yerleşim stüdyosu görünümü',
  'layout.manage': 'Yerleşim düzenleme ve yayınlama',
  'commission.manage': 'Komisyon yönetimi',
  'star.view': 'SIGO STAR görünümü',
  'star.manage': 'SIGO STAR yönetimi',
  'announcements.view': 'Web duyuruları görünümü',
  'announcements.manage': 'Web duyuruları yönetimi (oluştur, çevir, yayınla)',
  'feature_intros.view': 'Özellik tanıtımı pencereleri görünümü',
  'feature_intros.manage': 'Özellik tanıtımı yönetimi (oluştur, düzenle, sırala, yayınla)',
  'wardrobe.view': 'Karakter gardırobu görünümü ve önizleme',
  'wardrobe.manage': 'Karakter gardırobu yönetimi (parça ekle, düzenle, yayınla, gizle)',
  'admins.manage': 'Yönetici yönetimi',
  'audit.view': 'Denetim kaydı',
  'name_badges.view': 'Unvan/tik rozeti görünümü',
  'name_badges.manage': 'Unvan/tik rozeti oluşturma, yayınlama ve atama',
};
