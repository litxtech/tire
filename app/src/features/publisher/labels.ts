import type { AppLanguage, TranslationKey } from '@/i18n';
import type { PublisherApplicationStatus, PublisherCondition, PublisherPayoutStatus } from './types';

export const PUBLISHER_STATUS_KEYS: Record<PublisherApplicationStatus, TranslationKey> = {
  draft: 'publisher.status.draft',
  submitted: 'publisher.status.submitted',
  under_review: 'publisher.status.underReview',
  approved: 'publisher.status.approved',
  rejected: 'publisher.status.rejected',
  withdrawn: 'publisher.status.withdrawn',
};

export type PublisherStatusTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export const PUBLISHER_STATUS_TONES: Record<PublisherApplicationStatus, PublisherStatusTone> = {
  draft: 'neutral',
  submitted: 'accent',
  under_review: 'warning',
  approved: 'success',
  rejected: 'danger',
  withdrawn: 'neutral',
};

export const PAYOUT_STATUS_KEYS: Record<PublisherPayoutStatus, TranslationKey> = {
  sent: 'publisher.payout.status.sent',
  acknowledged: 'publisher.payout.status.acknowledged',
  disputed: 'publisher.payout.status.disputed',
  resolved: 'publisher.payout.status.resolved',
};

export const PAYOUT_STATUS_TONES: Record<PublisherPayoutStatus, PublisherStatusTone> = {
  sent: 'warning',
  acknowledged: 'success',
  disputed: 'danger',
  resolved: 'neutral',
};

/** Şart metni kullanıcının dilinden okunur; çeviri yoksa İngilizceye düşer. */
export function conditionText(condition: PublisherCondition, language: AppLanguage): string {
  return language === 'tr'
    ? condition.textTr || condition.textEn
    : condition.textEn || condition.textTr;
}

/** Başvuru durumuna göre üstteki durum şeridinin açıklaması. */
export function statusExplanation(
  status: PublisherApplicationStatus,
  photoCount: number,
  requiredPhotos: number
): TranslationKey | null {
  switch (status) {
    case 'draft':
      return photoCount < requiredPhotos
        ? 'publisher.statusHelp.draftPhotos'
        : 'publisher.statusHelp.draftReady';
    case 'submitted':
      return 'publisher.statusHelp.submitted';
    case 'under_review':
      return 'publisher.statusHelp.underReview';
    case 'approved':
      return 'publisher.statusHelp.approved';
    case 'rejected':
      return 'publisher.statusHelp.rejected';
    case 'withdrawn':
      return 'publisher.statusHelp.withdrawn';
    default:
      return null;
  }
}
