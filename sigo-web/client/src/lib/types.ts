export type Gender =
  | 'female'
  | 'male'
  | 'gay'
  | 'lesbian'
  | 'bisexual'
  | 'trans_woman'
  | 'trans_man'
  | 'non_binary'
  | 'other'
  | 'prefer_not_to_say';
export type AppLanguage =
  | 'en'
  | 'tr'
  | 'es'
  | 'fil'
  | 'ko'
  | 'zh'
  | 'ar'
  | 'pt'
  | 'hi'
  | 'ja'
  | 'fr'
  | 'de'
  | 'ru'
  | 'id'
  | 'th'
  | 'ms'
  | 'fa';

export const LANGUAGES: readonly { code: AppLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'tr', label: 'Türkçe' },
  { code: 'es', label: 'Español' },
  { code: 'fil', label: 'Filipino' },
  { code: 'ko', label: '한국어' },
  { code: 'zh', label: '简体中文' },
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
] as const;

export interface PublicProfile {
  id: string;
  publicId: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  gender: Gender | null;
  identityVerified: boolean;
  identityGender: 'male' | 'female' | null;
  pricePerMinute: number;
  createdAt: string;
}

export interface MyProfile extends PublicProfile {
  avatarKey: string | null;
  birthDate: string;
  language: AppLanguage;
  role: 'user' | 'admin' | 'superadmin';
  status: 'active' | 'restricted' | 'suspended';
  discoverable: boolean;
  showLastSeen: boolean;
  verificationStatus: 'declared' | 'pending' | 'verified' | 'failed' | 'restricted';
  updatedAt: string;
}

export interface DiscoverUser extends PublicProfile {
  isOnline: boolean;
  lastSeenAt: string | null;
  inCall: boolean;
  isVip: boolean;
}

export interface DiscoverFilters {
  countryCodes: string[];
  onlineOnly: boolean;
  minPrice: number;
  maxPrice: number;
  search: string;
  languageCodes: string[];
  minAge: number | null;
  maxAge: number | null;
  videoReady: boolean;
}

export interface ChatPeer {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  identityVerified: boolean;
  identityGender: 'male' | 'female' | null;
  language: string | null;
  pricePerMinute?: number;
}

export type MessageKind =
  | 'text'
  | 'image'
  | 'video'
  | 'audio'
  | 'file'
  | 'location'
  | 'system'
  | 'gift';

export interface MessageAttachment {
  id: string;
  kind: 'image' | 'video' | 'audio' | 'file' | 'location';
  url: string;
  fileName: string | null;
  contentType: string | null;
  sizeBytes: number | null;
  durationMs: number | null;
  width: number | null;
  height: number | null;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  clientId: string;
  body: string | null;
  kind: MessageKind;
  replyToId: string | null;
  editedAt: string | null;
  deletedAt: string | null;
  deletedForAll: boolean;
  createdAt: string;
  sender: ChatPeer;
  attachments: MessageAttachment[];
  reactions: { userId: string; emoji: string }[];
  receipts: { userId: string; deliveredAt: string | null; readAt: string | null }[];
  translations: Record<string, string>;
  status: 'queued' | 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
}

export interface ConversationSummary {
  id: string;
  peer: ChatPeer;
  online: boolean;
  lastSeenAt: string | null;
  unreadCount: number;
  pinned: boolean;
  archived: boolean;
  muted: boolean;
  lastReadAt: string | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  lastMessageKind: MessageKind | null;
}

export interface CoinPackage {
  id: string;
  code: string;
  name: string;
  priceMinor: number;
  currency: 'USD';
  baseCoins: number;
  bonusCoins: number;
  totalCoins: number;
  active: boolean;
  sortOrder: number;
  highlighted: boolean;
}

export interface CoinWallet {
  userId: string;
  purchasedCoins: number;
  bonusCoins: number;
  spentCoins: number;
  totalCoins: number;
  updatedAt: string;
}

export interface CoinTransaction {
  id: string;
  entryType: string;
  coinKind: 'purchased' | 'bonus';
  delta: number;
  balanceBefore: number;
  balanceAfter: number;
  status: string;
  createdAt: string;
}
