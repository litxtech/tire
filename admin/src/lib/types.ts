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
  'users.view': 'Kullanıcı görünümü',
  'users.email.view': 'E-posta görünümü',
  'users.mail.send': 'Kullanıcılara e-posta gönderme',
  'users.manage': 'Kullanıcı yönetimi',
  'users.info_requests.view': 'Kimlik/banka taleplerini maskeli listeleme',
  'users.info_requests.manage': 'Kimlik/banka talebi açma, inceleme ve ham beyan okuma',
  'users.info_requests.fields': 'Bilgi talebi alan/bölüm kataloğunu canlı yönetme',
  'calls.view': 'Görüşme metaverisi',
  'coin_packages.view': 'Paket görünümü',
  'coin_packages.manage': 'Paket yönetimi',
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
  'reports.view': 'Şikayet görünümü',
  'reports.manage': 'Şikayet kararı',
  'support.view': 'Destek görünümü',
  'support.manage': 'Destek yönetimi',
  'localization.view': 'Ülke/dil görünümü',
  'localization.manage': 'Ülke/dil yönetimi',
  'settings.view': 'Ayar görünümü',
  'settings.manage': 'Ayar yönetimi',
  'features.manage': 'Özellik kontrolü',
  'commission.manage': 'Komisyon yönetimi',
  'star.view': 'SIGO STAR görünümü',
  'star.manage': 'SIGO STAR yönetimi',
  'announcements.view': 'Web duyuruları görünümü',
  'announcements.manage': 'Web duyuruları yönetimi (oluştur, çevir, yayınla)',
  'admins.manage': 'Yönetici yönetimi',
  'audit.view': 'Denetim kaydı',
};
