import type { AvatarCharacterConfig } from '@/features/avatarBuilder/types';

export type FriendState = 'none' | 'outgoing' | 'incoming' | 'friends' | 'self' | 'blocked';

export type FriendListKind = 'friends' | 'incoming' | 'outgoing';

export type FriendTab = 'viewers' | FriendListKind;

/** Kabul edilmiş ilişkinin türü: arkadaş, dost ya da sevgili. */
export type RelationKind = 'friend' | 'dost' | 'partner';

/** Sıralama UI'da da kullanılır: önce sevgili, sonra dost, sonra arkadaş. */
export const RELATION_KINDS: RelationKind[] = ['friend', 'dost', 'partner'];

/** Kabul edilmiş ilişkide bekleyen tür değişikliği isteğinin yönü. */
export type FriendKindPendingDirection = 'incoming' | 'outgoing';

export interface FriendStateResult {
  state: FriendState;
  requestId: string | null;
  /** İlişki türü (kabul edilmişse veya bekleyen istekte); bilinmiyorsa null. */
  kind: RelationKind | null;
  /** Karşı tarafın onayını bekleyen yeni ilişki türü (varsa). */
  pendingKind: RelationKind | null;
  /** Bekleyen tür isteği bana mı geldi, ben mi gönderdim. */
  pendingDirection: FriendKindPendingDirection | null;
}

export interface FriendItem {
  requestId: string;
  userId: string;
  username: string;
  /** Ad/soyad (friend_list döndürürse); arama isimle de eşleşir. */
  firstName?: string | null;
  lastName?: string | null;
  avatarUrl: string | null;
  avatarCharacter?: AvatarCharacterConfig | null;
  /** Yalnızca kabul edilmiş ilişkilerde dolu. */
  relationKind?: RelationKind | null;
  createdAt: string | null;
  /** friend_list yalnızca arkadaşlar dalında doldurur. */
  isOnline?: boolean;
  /** Son görülme; kişi paylaşmayı kapattıysa null gelir. */
  lastSeenAt?: string | null;
  hasStory?: boolean;
  storyUnseen?: boolean;
  storyFirstId?: string | null;
  /** Sessiz kısıt: bu kişi bana mesaj atamaz, beni arayamaz. */
  restricted?: boolean;
}

/** Profil sayfasındaki "Dostlar" kartı için tek satır ilişki. */
export interface ProfileRelation {
  userId: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  avatarCharacter: AvatarCharacterConfig | null;
  kind: RelationKind;
  since: string | null;
}
