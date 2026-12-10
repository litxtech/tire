import type { AppLanguage } from '@/i18n/languages';

export type AccountRole = 'user' | 'admin' | 'superadmin';
export type AccountStatus = 'active' | 'restricted' | 'suspended';
export type AgeVerificationStatus = 'declared' | 'pending' | 'verified' | 'failed' | 'restricted';

export type { AppLanguage };

/** Herkese açık profil alanları (RLS: public read). */
export interface PublicProfile {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  pricePerMinute: number;
  createdAt: string;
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
  updatedAt: string;
}

export interface ProfileUpdateInput {
  username: string;
  firstName: string | null;
  lastName: string | null;
  bio: string | null;
  countryCode: string;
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
  | 'other';

export type ReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';

export interface UserReport {
  id: string;
  reportedUserId: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  createdAt: string;
}
