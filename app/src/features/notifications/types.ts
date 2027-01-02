export type NotificationKind =
  | 'like'
  | 'comment'
  | 'friend_request'
  | 'friend_accept'
  | 'profile_view'
  | 'message'
  | 'missed_call'
  // Yayıncı uygulamaya dönünce kendisini arayıp ulaşamayanlara "geri döndü"
  // bildirimi gönderir; bildirimdeki "Ara" eylemi doğrudan arama başlatır.
  | 'call_return'
  | 'task'
  | 'gift'
  | 'private_photo_sale'
  | 'finance'
  | 'story_like'
  | 'story_reply'
  | 'new_story'
  // Canlı yayın başladı: yayıncının arkadaşlarına gider, tıklanınca yayın
  // sahnesi (/live/[id]) açılır.
  | 'live_start'
  // Otomatik eşleştirme: sistem en aktif uygun kadın-erkek çifti için DM açar
  // ve iki tarafa da bu bildirimi gönderir; tıklanınca odaya gider.
  | 'auto_match'
  // Seans ayır: onay, hatırlatma, çaldırma, sonuç ve iade aşamaları tek türde
  // toplanır; aşama `data.stage` üzerinden ayrılır.
  | 'reservation'
  | 'system';

export interface NotificationActor {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
}

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  createdAt: string;
  readAt: string | null;
  groupKey: string | null;
  previewUrl: string | null;
  actor: NotificationActor | null;
  data: Record<string, unknown>;
}

export interface NotificationEntry {
  key: string;
  kind: NotificationKind;
  items: NotificationItem[];
  count: number;
  createdAt: string;
  unread: boolean;
  previewUrl: string | null;
  actor: NotificationActor | null;
  data: Record<string, unknown>;
}

export interface NotificationSettings {
  likes: boolean;
  comments: boolean;
  friendRequests: boolean;
  profileViews: boolean;
  messages: boolean;
  calls: boolean;
  tasks: boolean;
  finance: boolean;
  privatePhotoSales: boolean;
  gifts: boolean;
  stories: boolean;
  reservations: boolean;
  weeklyWealth: boolean;
  announcements: boolean;
  /** Arkadaşların canlı yayın başlangıç bildirimleri (merkez + push). */
  liveStarts: boolean;
  /** Otomatik eşleşme odaları bildirimleri. */
  autoMatch: boolean;
  /** Davet ödülleri (görev anahtarından bağımsız). */
  referral: boolean;
  /** Yayıncılık başvuru/inceleme bildirimleri. */
  publisher: boolean;
  /** Ajans bildirimleri. */
  agency: boolean;
  /** Geri dönüş hatırlatmaları (duyurulardan bağımsız). */
  reengagement: boolean;
  /** Hesap durumu bildirimleri. */
  accountNotices: boolean;
  /** Yönetici uyarıları. */
  adminWarnings: boolean;
  /** Yönetim içi bildirimler (yöneticiler + resmî mesaj bildirimleri). */
  adminAlerts: boolean;
}

export type NotificationSettingsPatch = Partial<NotificationSettings>;
