import type { AppLanguage } from '@/i18n/languages';
import type { AvatarCharacterConfig } from '@/features/avatarBuilder/types';

export type AccountRole = 'user' | 'admin' | 'superadmin';
export type AccountStatus = 'active' | 'restricted' | 'suspended';
export type AgeVerificationStatus = 'declared' | 'pending' | 'verified' | 'failed' | 'restricted';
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

export type { AppLanguage };

/** Herkese açık profil alanları (RLS: public read). */
export interface PublicProfile {
  id: string;
  /** Benzersiz, kalıcı 10 haneli kullanıcı kimliği. */
  publicId: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  /** Daire avatarın depodaki anahtarı; uygulamanın ürettiği karakter portresini ayırt eder. */
  avatarKey?: string | null;
  countryCode: string | null;
  gender: Gender | null;
  /** Kimlik doğrulaması yönetici tarafından onaylandı mı (mavi/pembe tik). */
  identityVerified: boolean;
  /** Onaylanan kimlikteki cinsiyet; tik rengini belirler. */
  identityGender?: 'male' | 'female' | null;
  pricePerMinute: number;
  createdAt: string;
  /** 2.800+ coin paketi alınca 3 gün geçerli, gizlenmemiş animasyonlu Zengin etiketi. */
  isRich?: boolean;
  /** Sigo yayıncılığı başvurusu onaylandı mı? Onaylı yayıncılara "Yayıncı" unvanı gösterilir. */
  isPublisher?: boolean;
  /** Profilde tam boy gösterilen şeffaf karakter; yoksa profil fotoğrafı kullanılır. */
  avatarCharacter?: AvatarCharacterConfig | null;
  /**
   * Kapakta sahibin yanında duran ikinci karakter (sevgili/dost/arkadaşın kendi
   * karakteri) gizlendi mi? İlişki türü ve dostluk korunur; yalnızca sahibi
   * `set_cover_companion_hidden` RPC'siyle değiştirir.
   */
  coverCompanionHidden?: boolean;
}

export interface ProfileStats {
  views: number;
  calls: number;
}

/**
 * Profilin "Hareketlerim" alanı. Tanım tek yerde dursun diye istatistik
 * modülünden gelir; ajans yüzeyleri de aynı şekli kullanır.
 */
export type { ActivityStats } from '@/features/stats/types';

export interface ProfileViewer {
  userId: string;
  username: string;
  avatarUrl: string | null;
  viewedAt: string | null;
}

/** Yalnızca sahibinin ve yöneticilerin gördüğü özel alanlar. */
export interface MyProfile extends PublicProfile {
  avatarKey: string | null;
  birthDate: string;
  language: AppLanguage;
  role: AccountRole;
  status: AccountStatus;
  verificationStatus: AgeVerificationStatus;
  discoverable: boolean;
  showLastSeen: boolean;
  /** Zengin etiketinin sunucudaki bitiş zamanı (ISO); yoksa null. */
  richBadgeExpiresAt: string | null;
  /** Etiketin süresi hâlâ geçerli mi (gizlenmiş olsa bile)? */
  richBadgeActive?: boolean;
  /** Kullanıcı Zengin etiketini geçici olarak gizledi mi? */
  richBadgeHidden: boolean;
  updatedAt: string;
}

export interface ProfileUpdateInput {
  username: string;
  firstName: string | null;
  lastName: string | null;
  bio: string | null;
  countryCode: string;
  gender: Gender | null;
  pricePerMinute: number;
  discoverable: boolean;
}

export interface BlockedUser {
  blockedId: string;
  createdAt: string;
  profile: PublicProfile | null;
}

export type ReportReason =
  | 'harassment'
  | 'fake_account'
  | 'minor_suspicion'
  | 'inappropriate_behavior'
  | 'fraud'
  | 'spam'
  | 'child_safety'
  | 'non_consensual'
  | 'threats'
  | 'other';

export type ReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';

export interface UserReport {
  id: string;
  reportedUserId: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  createdAt: string;
  profile: PublicProfile | null;
}
